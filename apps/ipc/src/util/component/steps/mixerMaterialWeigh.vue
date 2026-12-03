<script setup lang="ts">
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';
import { hiprint } from 'vue-plugin-hiprint';

import {
  Button,
  Card,
  Col,
  DatePicker,
  Form,
  Input,
  message,
  Modal,
  Row,
  Space,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  issueWeightLabel,
  queryPrintTemplateDetails,
  searchLot,
  searchWeightRecord,
  selectMaterialWeight,
} from '#/api';
import { $t } from '#/locales';
import MaterialWeighDrawer from '#/util/component/drawers/MaterialWeighDrawer.vue';
import { formatThousands } from '#/util/index.js';

import ReIssueDrawer from '../drawers/ReIssueDrawer.vue';

defineOptions({
  name: 'MixerMaterialWeigh',
});

/**
 * 搅拌材料称重管理：工序步骤组件标准入参（与作业平台其它 steps 组件保持一致）
 */
const props = defineProps({
  functionId: { type: Number, default: 0 },
  workstationCode: { type: String, default: '' },
  /** 工序（搅拌机为 6，混合水为 1），由外部传入 */
  processType: { type: Number, default: 6 },
  /** 工序编号，由外部传入 */
  processCode: { type: String, default: '' },
});

// region 顶部：查询条件

const queryParams = ref<any>({
  lineName: '',
  // 指示日期默认为当前日期
  planDateStart: dayjs().format('YYYY-MM-DD'),
});

/** 查询参数格式化：处理时间范围并剔除空值字段 */
function formatQueryParams() {
  const source: any = { ...queryParams.value };
  const params: any = {};
  // 时间范围转换为 startTime/endTime，其余字段剔除空值
  Object.keys(source).forEach((key) => {
    const value = source[key];
    if (key === 'planDateRange') {
      if (Array.isArray(value) && value.length === 2) {
        params.startTime = value[0];
        params.endTime = value[1];
      }
      return;
    }
    if (value === undefined || value === '' || value === null) {
      return;
    }
    params[key] = value;
  });
  return params;
}

/** 查询工单列表 */
async function queryWorkSheetList({ page }: any) {
  const res = await searchLot({
    ...formatQueryParams(),
    processType: props.processType,
    pageNum: page.currentPage,
    pageSize: page.pageSize,
  });
  return { total: res.total, items: res.list };
}

/** 工单列表 */
const gridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      field: 'startTime',
      title: $t('mixerMaterialWeigh.createTime'),
      minWidth: 140,
    },
    {
      field: 'lotCode',
      title: $t('mixerMaterialWeigh.lotCode'),
      minWidth: 120,
    },
    {
      field: 'productCode',
      title: $t('mixerMaterialWeigh.productCode'),
      minWidth: 110,
    },
    {
      field: 'productName',
      title: $t('mixerMaterialWeigh.productName'),
      minWidth: 130,
    },
    {
      field: 'lineName',
      title: $t('mixerMaterialWeigh.lineName'),
      minWidth: 100,
    },
    // {
    //   field: 'weight',
    //   title: $t('mixerMaterialWeigh.weight'),
    //   minWidth: 100,
    // },
    { field: 'unit', title: $t('mixerMaterialWeigh.unit'), minWidth: 80 },
    {
      field: 'batch',
      title: $t('mixerMaterialWeigh.batch'),
      minWidth: 90,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ],
  height: 320,
  stripe: true,
  radioConfig: { trigger: 'row', highlight: true },
  proxyConfig: {
    ajax: {
      query: queryWorkSheetList,
    },
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const gridEvents: VxeGridListeners<any> = {
  radioChange: ({ row }: any) => {
    selectedWorkSheet.value = row;
    // 选中工单后，重新加载左侧材料列表与右侧称重记录
    loadMaterialList();
    loadWeightRecords();
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents, gridOptions });

const selectedWorkSheet = ref<any>(null);

function handleQuery() {
  gridApi.reload();
}

function handleReset() {
  queryParams.value = {
    lineName: '',
    planDateStart: dayjs().format('YYYY-MM-DD'),
  };
  gridApi.reload();
}
// endregion

// region 左栏：材料列表
/** 按选中工单查询材料列表（左侧材料列表与抽屉材料列表复用） */
function queryMaterialList(): Promise<{ items: any[] }> {
  const ws = selectedWorkSheet.value;
  if (!ws) return Promise.resolve({ items: [] });
  return selectMaterialWeight({
    workSheetId: ws.workWeekId,
    productCode: ws.productCode,
    batch: ws.batch,
    weight: ws.weight,
    lotId: ws.id,
  })
    .then((res) => ({ items: Array.isArray(res) ? res : [] }))
    .catch(() => {
      message.error($t('mixerMaterialWeigh.loadFailed'));
      return { items: [] };
    });
}

const materialGridOptions: VxeGridProps<any> = {
  // 已称重（actualWt 有值）的行显示为绿色
  rowClassName: ({ row }: any) =>
    row.actualWt ? 'ipc-grid-row bg-green-500/15' : 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    {
      field: 'materialName',
      title: $t('mixerMaterialWeigh.materialName'),
      minWidth: 120,
    },
    {
      field: 'materialCode',
      title: $t('mixerMaterialWeigh.materialCode'),
      minWidth: 110,
    },
    {
      field: 'productWt',
      title: $t('mixerMaterialWeigh.weight'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'upperProductWt',
      title: $t('mixerMaterialWeigh.upperProductWt'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'lowerProductWt',
      title: $t('mixerMaterialWeigh.lowerProductWt'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    { field: 'unit', title: $t('mixerMaterialWeigh.unit'), minWidth: 80 },
  ],
  height: 350,
  stripe: true,
  // 材料列表仅展示查询结果，不需要分页与手动查询
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: queryMaterialList,
    },
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

/** 称重抽屉实例 */
const weighDrawerRef = ref();

const materialGridEvents: VxeGridListeners<any> = {
  cellClick: () => {
    // 点击材料行打开称重抽屉，材料信息通过扫码标签获取
    weighDrawerRef.value?.open();
  },
};

const [Grid2, gridApi2] = useVbenVxeGrid({
  gridEvents: materialGridEvents,
  gridOptions: materialGridOptions,
});

function loadMaterialList() {
  // 通过 proxy 查询：未选中工单时返回空数据，有选中才调用接口
  gridApi2.reload();
}
// endregion

// region 右栏：保存的称重记录
/** 按选中工单查询称重记录 */
async function queryWeightRecordList() {
  const ws = selectedWorkSheet.value;
  if (!ws) return { items: [] };
  try {
    const res = await searchWeightRecord(String(ws.id));
    return { items: Array.isArray(res) ? res : [] };
  } catch {
    message.error($t('mixerMaterialWeigh.loadFailed'));
    return { items: [] };
  }
}

const recordGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    {
      field: 'palletLabel',
      title: $t('mixerMaterialWeigh.palletLabel'),
      minWidth: 130,
    },
    {
      field: 'scanLabel',
      title: $t('mixerMaterialWeigh.scanLabel'),
      minWidth: 150,
    },
    {
      field: 'materialName',
      title: $t('mixerMaterialWeigh.materialName'),
      minWidth: 120,
    },
    {
      field: 'materialCode',
      title: $t('mixerMaterialWeigh.materialCode'),
      minWidth: 110,
    },
    {
      field: 'actualWt',
      title: $t('mixerMaterialWeigh.actualWt'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    { field: 'unit', title: $t('mixerMaterialWeigh.unit'), minWidth: 80 },
  ],
  height: 310,
  stripe: true,
  // 称重记录仅展示保存结果，不需要分页与手动查询
  pagerConfig: { enabled: false },
  proxyConfig: {
    ajax: {
      query: queryWeightRecordList,
    },
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const [Grid3, gridApi3] = useVbenVxeGrid({ gridOptions: recordGridOptions });

function loadWeightRecords() {
  // 通过 proxy 查询：未选中工单时返回空数据，有选中才调用接口
  gridApi3.reload();
}
// endregion

// region 发行/重新发行
const issuing = ref(false);

/** 重新发行抽屉实例 */
const reIssueDrawerRef = ref();

/** 发行后打印所用的模板名称（编号） */
const PRINT_TEMPLATE_NAME = '1002';

/** 重新发行称重标签：打开重新发行抽屉，并传入当前工序 */
function handleReIssue() {
  reIssueDrawerRef.value?.open(props.processType);
}

/**
 * 打印托盘标签：按模板编号取模板，打印发行返回的记录（对象内包含所有打印字段）
 * @param res 发行接口返回数据，为包含所有打印字段的对象（palletLabel 等字段）
 * @returns {void} 无返回值
 * @throws 不主动抛出异常，模板解析失败时仅在控制台输出
 * @since 2026-10-10 00:00:00
 */
function printPalletLabel(res: any) {
  // res 即打印数据对象本身（请求层已解包 data，兼容未解包 res.data 的情况）
  const record = Array.isArray(res) ? res?.[0] : (res?.data ?? res);
  if (!record) {
    return;
  }
  queryPrintTemplateDetails(PRINT_TEMPLATE_NAME).then((templateRes: any) => {
    try {
      const template = JSON.parse(templateRes.printData);
      const hiprintTemplate = new hiprint.PrintTemplate({ template });
      hiprintTemplate.print([record], { leftOffset: -1, topOffset: -1 });
    } catch {
      console.error('模板解析失败');
    }
  });
}

/**
 * 发行称重标签：二次确认后调用发行接口，成功后打印返回的托盘标签
 * @returns {void} 无返回值
 * @throws 不主动抛出异常，失败时提示发行失败
 * @since 2026-10-10 00:00:00
 */
function handleIssue() {
  const ws = selectedWorkSheet.value;
  if (!ws) {
    message.warning($t('mixerMaterialWeigh.plsSelectWorkSheet'));
    return;
  }
  Modal.confirm({
    title: $t('mixerMaterialWeigh.issueConfirmTitle'),
    content: $t('mixerMaterialWeigh.issueConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () => {
      issuing.value = true;
      return issueWeightLabel(ws.id)
        .then((res: any) => {
          message.success($t('mixerMaterialWeigh.issueSuccess'));
          loadWeightRecords();
          printPalletLabel(res);
        })
        .finally(() => {
          issuing.value = false;
        });
    },
  });
}
// endregion
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 顶部：查询条件 -->
    <Card :body-style="{ padding: '4px' }">
      <Form layout="inline" class="mb-3 flex-wrap items-end gap-2">
        <Form.Item :label="$t('mixerMaterialWeigh.lineName')">
          <Input
            v-model:value="queryParams.lineName"
            :placeholder="$t('mixerMaterialWeigh.lineNamePlaceholder')"
            allow-clear
          />
        </Form.Item>
        <Form.Item :label="$t('mixerMaterialWeigh.planDateStart')">
          <DatePicker
            v-model:value="queryParams.planDateStart"
            value-format="YYYY-MM-DD"
            :placeholder="$t('mixerMaterialWeigh.datePlaceholder')"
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

    <!-- 中部：工单列表（单选） -->
    <Card :body-style="{ padding: '4px' }">
      <Grid>
        <!-- <template #toolbar-tools></template> -->
      </Grid>
    </Card>

    <!-- 下部：左右两栏 -->
    <Row :gutter="16">
      <Col :xs="24" :lg="12">
        <Card :body-style="{ padding: '4px' }">
          <Grid2>
            <!-- <template #toolbar-tools>123</template> -->
          </Grid2>
        </Card>
      </Col>
      <Col :xs="24" :lg="12">
        <Card :body-style="{ padding: '4px' }">
          <Grid3>
            <!-- <template #toolbar-tools></template> -->
          </Grid3>
          <div class="mt-2 flex justify-end">
            <Space>
              <Button @click="handleReIssue">
                {{ $t('mixerMaterialWeigh.reIssue') }}
              </Button>
              <Button type="primary" :loading="issuing" @click="handleIssue">
                {{ $t('mixerMaterialWeigh.issue') }}
              </Button>
            </Space>
          </div>
        </Card>
      </Col>
    </Row>

    <!-- 称重抽屉：基本信息 → 实时称重信息 → 材料列表 -->
    <MaterialWeighDrawer
      ref="weighDrawerRef"
      :process-type="processType"
      :work-sheet="selectedWorkSheet"
      @success="loadWeightRecords"
    />

    <!-- 重新发行抽屉 -->
    <ReIssueDrawer ref="reIssueDrawerRef" />
  </div>
</template>

<style scoped></style>
