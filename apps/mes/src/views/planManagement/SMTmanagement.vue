<script lang="ts" setup>
/**
 * [INPUT]: 依赖 #/api (smtWorksheetSearch/smtWorksheetDelete/smtWorksheetExport/
 *         smtDownloadTemplate/smtAllLineList)、
 *         #/util (queryAuth)、#/locales ($t)、
 *         planManagementDrawer 目录组件 (WorkSheetDrawer/BarcodePrintModal)
 * [OUTPUT]: 对外提供 SMTmanagement 页面组件，提供工单管理 CRUD、导出、上传、打印、条码打印等功能
 * [POS]: 属于计划管理(planManagement)模块的 SMT 工单列表主页面，通过路由 /planManagement/SMTmanagement 访问
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-06-18 10:43:00
 */
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { h, onMounted, ref } from 'vue';
import { hiprint } from 'vue-plugin-hiprint';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiSearch } from '@vben/icons';
import { useAccessStore } from '@vben/stores';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Form,
  FormItem,
  Input,
  message,
  Popconfirm,
  RangePicker,
  Select,
  Space,
  Tooltip,
  Upload,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  queryPrintTemplateDetails,
  smtAllLineList,
  smtDownloadTemplate,
  smtWorksheetDelete,
  smtWorksheetExport,
  smtWorksheetSearch,
  worksheetUpdateStatus,
} from '#/api';
import { $t } from '#/locales';
import { queryAuth } from '#/util';
import { formatThousands } from '#/util/formatter-util';

import OutputReportDrawer from '../../util/component/planManagementDrawer/OutputReportDrawer.vue';
import WorkSheetDrawer from '../../util/component/planManagementDrawer/WorkSheetDrawer.vue';

// 路由信息
const route = useRoute();
const accessStore = useAccessStore();

// region 权限
const author = ref<string[]>([]);
// endregion

// region 线别下拉
const lineOptions = ref<any[]>([]);

function loadLineOptions() {
  smtAllLineList(1).then((res: any) => {
    lineOptions.value = (Array.isArray(res) ? res : []).map((item: any) => ({
      value: item.id,
      label: item.lineName,
    }));
  });
}
// endregion

// region 查询参数
// 查询参数（计划时间默认当前日期起、后 3 个月止）
const queryParams = ref<any>({
  workSheetCode: '',
  plannedTime: [dayjs(), dayjs().add(3, 'month')],
  planCode: '',
  productCode: '',
  productName: '',
  lineId: undefined,
});

const isAsc = ref<boolean>(false);
// endregion

// region 表格配置
/**
 * 数量格式化：保留两位小数，空值原样返回
 * @param {{ cellValue: any }} params - vxe-table formatter 参数
 * @returns {string} 格式化后的数值文本
 * @since 2026-11-21
 */
function qtyFormatter({ cellValue }: { cellValue: any }) {
  return cellValue === null || cellValue === undefined || cellValue === ''
    ? ''
    : Number(cellValue).toFixed(2);
}

const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  checkboxConfig: { highlight: true, range: true, reserve: true },
  rowConfig: { keyField: 'id' },
  columns: [
    { type: 'checkbox', width: 50, fixed: 'left' },
    {
      title: $t('page.common.serialNumber'),
      type: 'seq',
      width: 50,
      minWidth: 50,
    },
    {
      field: 'planDateStart',
      title: $t('SMTmanagement.plannedTime'),
      minWidth: 130,
    },
    {
      field: 'planDateStop',
      title: $t('SMTmanagement.planDateStop'),
      minWidth: 130,
    },
    {
      field: 'workSheetCode',
      title: $t('SMTmanagement.workOrderNumber'),
      minWidth: 150,
    },
    { field: 'planCode', title: $t('SMTmanagement.planNumber'), minWidth: 150 },
    {
      field: 'lineName',
      title: $t('SMTmanagement.taskLine'),
      minWidth: 110,
    },
    // {
    //   field: 'subProductName',
    //   title: $t('SMTmanagement.subProductName'),
    //   minWidth: 200,
    //   showOverflow: true,
    // },
    // { field: 'sideNo', title: $t('SMTmanagement.sideNo'), minWidth: 100 },
    {
      field: 'workSheetPlanNumber',
      title: $t('SMTmanagement.workSheetPlanNumber'),
      minWidth: 110,
      fixed: 'right',
      align: 'right',
      headerAlign: 'center',
      formatter: qtyFormatter,
    },
    {
      field: 'workSheetFinishNumber',
      title: $t('SMTmanagement.workSheetFinishNumber'),
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'productName',
      title: $t('SMTmanagement.productName'),
      minWidth: 200,
      showOverflow: true,
    },
    {
      field: 'subPlanNumber',
      title: $t('SMTmanagement.subPlanNumber'),
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'productCode',
      title: $t('SMTmanagement.productNumber'),
      minWidth: 100,
    },
    // {
    //   field: 'worksheetCodea',
    //   title: $t('SMTmanagement.worksheetCodea'),
    //   minWidth: 110,
    // },
    // {
    //   field: 'subProductCode',
    //   title: $t('SMTmanagement.subProductCode'),
    //   minWidth: 150,
    // },
    // {
    //   field: 'subPlanCode',
    //   title: $t('SMTmanagement.subPlanCode'),
    //   minWidth: 150,
    // },
    {
      field: 'produceUnarrangedNumber',
      title: $t('SMTmanagement.produceUnarrangedNumber'),
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'produceNotFinishNumber',
      title: $t('SMTmanagement.produceNotFinishNumber'),
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'produceWorkshop',
      title: $t('SMTmanagement.produceWorkshop'),
      minWidth: 100,
    },
    { field: 'remark', title: $t('SMTmanagement.remark'), minWidth: 100 },
    {
      field: 'updateUsername',
      title: $t('SMTmanagement.updateUsername'),
      minWidth: 100,
    },
    {
      field: 'updateTime',
      title: $t('SMTmanagement.updateTime'),
      minWidth: 150,
      slots: { default: 'updateTimeSlot' },
    },
    {
      field: 'status',
      title: $t('SMTmanagement.status'),
      minWidth: 100,
      slots: { default: 'statusSlot' },
    },
    {
      field: 'goodQty',
      title: $t('SMTmanagement.goodQty'),
      minWidth: 110,
      fixed: 'right',
      align: 'right',
      headerAlign: 'center',
      formatter: qtyFormatter,
    },
    {
      field: 'defectQty',
      title: $t('SMTmanagement.defectQty'),
      minWidth: 110,
      fixed: 'right',
      align: 'right',
      headerAlign: 'center',
      formatter: qtyFormatter,
    },
    {
      field: 'remainQty',
      title: $t('SMTmanagement.remainQty'),
      minWidth: 110,
      fixed: 'right',
      align: 'right',
      headerAlign: 'center',
      formatter: qtyFormatter,
    },
    {
      field: 'action',
      title: $t('common.action'),
      fixed: 'right',
      minWidth: 250,
      slots: { default: 'action' },
    },
  ],
  height: 500,
  stripe: true,
  sortConfig: { multiple: true },
  showFooter: true,
  proxyConfig: {
    ajax: {
      query: async ({ page }: any) => {
        return await queryData({
          page: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  footerMethod: ({ columns }: any) => {
    const s = summaryData.value;
    // 无合计数据时返回空内容行，保持表尾渲染结构稳定（避免多次查询后表尾错位）
    if (!s || Object.keys(s).length === 0) {
      return [columns.map(() => '')];
    }
    return [
      columns.map((col: any) => {
        if (col.type === 'seq') return $t('SMTmanagement.total');
        if (col.field === 'workSheetPlanNumber') {
          return qtyFormatter({ cellValue: s.workSheetPlanNumber });
        }
        if (col.field === 'goodQty') {
          return qtyFormatter({ cellValue: s.goodQty });
        }
        if (col.field === 'defectQty') {
          return qtyFormatter({ cellValue: s.defectQty });
        }
        if (col.field === 'remainQty') {
          return qtyFormatter({ cellValue: s.remainQty });
        }
        return '-';
      }),
    ];
  },
  footerSpanMethod: ({ column }: any) => {
    const s = summaryData.value;
    if (!s || Object.keys(s).length === 0) return;
    const col = column;
    // 注意：合并不能跨 fixed 固定列边界，否则表尾会覆盖右侧固定列
    // 序号列开始合并前 6 列（序号+计划时间+结束时间+工单号+计划号+任务产线）显示"合计"
    if (col.type === 'seq') return { rowspan: 1, colspan: 6 };
    // 被前 6 列合并覆盖的列
    if (
      [
        'lineName',
        'planCode',
        'planDateStart',
        'planDateStop',
        'workSheetCode',
      ].includes(col.field)
    ) {
      return { rowspan: 0, colspan: 0 };
    }
    // workSheetFinishNumber 列开始合并中间 11 个非固定列（到 status 为止）
    if (col.field === 'workSheetFinishNumber')
      return { rowspan: 1, colspan: 11 };
    // 被中间合并覆盖的列
    if (
      [
        'produceNotFinishNumber',
        'produceUnarrangedNumber',
        'produceWorkshop',
        'productCode',
        'productName',
        'remark',
        'status',
        'subPlanNumber',
        'updateTime',
        'updateUsername',
      ].includes(col.field)
    ) {
      return { rowspan: 0, colspan: 0 };
    }
    // 其余列（workSheetPlanNumber/goodQty/defectQty/remainQty/action，均为右固定列）各自独立显示
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const gridEvents: VxeGridListeners<any> = {
  sortChange: ({ sortList }: any) => {
    if (sortList && sortList.length > 0) {
      isAsc.value = sortList[0].order === 'asc';
      gridApi.reload();
    }
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents, gridOptions });
const summaryData = ref<any>({});
// endregion

// region 查询数据
/**
 * 重置查询条件并刷新列表（计划时间回到默认范围）
 * @since 2026-11-04
 */
function handleReset() {
  queryParams.value = {
    workSheetCode: '',
    plannedTime: [dayjs(), dayjs().add(3, 'month')],
    planCode: '',
    productCode: '',
    productName: '',
    lineId: undefined,
  };
  gridApi.reload();
}

function queryData({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    const params: any = {
      ...queryParams.value,
      processType: 1,
      isAsc: isAsc.value ? 1 : 2,
    };
    // 处理日期范围
    if (params.plannedTime && params.plannedTime.length === 2) {
      params.planDateStart = dayjs(params.plannedTime[0]).format('YYYY-MM-DD');
      params.planDateEnd = dayjs(params.plannedTime[1]).format('YYYY-MM-DD');
    }
    delete params.plannedTime;

    smtWorksheetSearch({
      ...params,
      pageNum: page,
      pageSize,
    })
      .then((res: any) => {
        summaryData.value = res?.summary ?? {};
        resolve({
          total: res?.total ?? 0,
          items: res?.results ?? res?.list ?? [],
        });
      })
      .catch((error: any) => reject(error));
  });
}
// endregion

// region 导出
function handleExport() {
  const params: any = {
    ...queryParams.value,
    processType: 1,
    isAsc: isAsc.value ? 1 : 2,
  };
  if (params.plannedTime && params.plannedTime.length === 2) {
    params.planDateStart = dayjs(params.plannedTime[0]).format('YYYY-MM-DD');
    params.planDateEnd = dayjs(params.plannedTime[1]).format('YYYY-MM-DD');
  }
  delete params.plannedTime;
  smtWorksheetExport({ ...params, pageNum: 1, pageSize: 1_040_000 }).then(
    (res: any) => {
      if (res) window.open(res, '_blank');
    },
  );
}
// endregion

// region 模板下载
function handleDownloadTemplate() {
  smtDownloadTemplate().then((res: any) => {
    if (res) window.open(res, '_blank');
  });
}
// endregion

// region 上传
const headers = ref<any>({
  Authorization: accessStore.accessToken,
});
const action = ref<string>(
  `/ht/${import.meta.env.VITE_GLOB_MES_MAIN}/plan/worksheet/saveByExcel`,
);
const fileList = ref<any>([]);

function handleUploadChange(info: any) {
  if (info.file.status === 'done') {
    gridApi.reload();
    message.success($t('page.common.uploadSuccess'));
  } else if (info.file.status === 'error') {
    const errorMessage =
      info.file.response?.message || $t('planManagement.uploadFailed');
    message.error(errorMessage);
  }
}
// endregion

// region 正序/反序
function handleAsc() {
  isAsc.value = true;
  gridApi.reload();
}
function handleDesc() {
  isAsc.value = false;
  gridApi.reload();
}
// endregion

// region 新增/编辑/修改时间
const workSheetDrawerRef = ref();
const outputReportDrawerRef = ref();

function handleCreate() {
  workSheetDrawerRef.value.open('create');
}

function handleUpdate(row: any) {
  workSheetDrawerRef.value.open('update', row);
}

// function handleTimeChange(row: any) {
//   workSheetDrawerRef.value.open('timeChange', row);
// }

/**
 * 打开结束上报抽屉
 * @param row 工单行数据
 * @since 2026-08-11
 */
function handleOutputReport(row: any) {
  outputReportDrawerRef.value.open(row);
}
// endregion

// region 删除
function handleDelete(row: any) {
  smtWorksheetDelete(row.id).then(() => {
    message.success($t('SMTmanagement.deleteSuccess'));
    gridApi.reload();
  });
}
// endregion

// region 条码打印

/**
 * 单条工单打印
 *
 * 打印内容与批量打印一致，仅打印当前点击行
 *
 * @param row 当前行工单数据
 * @since 2026-09-22
 */
// function handleBarcodePrint(row: any) {
//   printWorksheets([row]);
// }
// endregion

// region 结束工单
function handleEndWorkOrder(row: any) {
  worksheetUpdateStatus({ id: row.id, status: '10' }).then(() => {
    message.success($t('SMTmanagement.endWorkOrderSuccess'));
    gridApi.reload();
  });
}
// endregion

// region 打印

/**
 * 工单打印模板编码
 */
const PRINT_TEMPLATE_CODE = '工单管理_流转卡';

/**
 * 打印工单
 *
 * 打印内容包含工单编号、计划号、工单计划数、产品名称
 *
 * @param rows 需要打印的工单行数据
 * @since 2026-09-22
 */
function printWorksheets(rows: any[]) {
  if (!rows || rows.length === 0) {
    message.warning($t('basic.pleaseSelectAtLeastOne'));
    return;
  }

  const printData = rows.map((row: any) => ({
    workSheetCode: row.workSheetCode,
    planCode: row.planCode,
    workSheetPlanNumber: row.workSheetPlanNumber,
    productName: row.productName,
    barcode: row.workSheetCode,
  }));

  queryPrintTemplateDetails(PRINT_TEMPLATE_CODE)
    .then((res: any) => {
      try {
        const templateRef = JSON.parse(res.printData);
        const hiprintTemplate = new hiprint.PrintTemplate({
          template: templateRef,
        });
        hiprintTemplate.print(printData, { leftOffset: -1, topOffset: -1 });
      } catch {
        message.error($t('planManagement.parseTemplateFailed'));
      }
    })
    .catch((error: any) => {
      message.error(error?.message || $t('planManagement.printFailed'));
    });
}

/**
 * 批量打印选中工单
 *
 * @since 2026-09-22
 */
function handlePrint() {
  printWorksheets(gridApi.grid.getCheckboxRecords() || []);
}
// endregion

// region 初始化
onMounted(() => {
  queryAuth(route.meta.code as string).then((data) => {
    author.value = data;
  });
  loadLineOptions();
});
// endregion
</script>

<template>
  <Page>
    <!-- 搜索区域 -->
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <FormItem
          :label="$t('SMTmanagement.workOrderNumber')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.workSheetCode" />
        </FormItem>
        <FormItem
          :label="$t('SMTmanagement.plannedTime')"
          style="margin-bottom: 1em"
        >
          <RangePicker v-model:value="queryParams.plannedTime" />
        </FormItem>
        <FormItem
          :label="$t('SMTmanagement.planNumber')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.planCode" />
        </FormItem>
        <FormItem
          :label="$t('SMTmanagement.productNumber')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.productCode" />
        </FormItem>
        <FormItem
          :label="$t('SMTmanagement.productName')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.productName" />
        </FormItem>
        <FormItem
          :label="$t('SMTmanagement.taskLine')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.lineId"
            :options="lineOptions"
            :placeholder="$t('baseInfo.selectPlaceholder')"
            allow-clear
            style="width: 180px"
          />
        </FormItem>
        <FormItem style="margin-bottom: 1em">
          <Button
            :icon="h(MdiSearch, { class: 'inline-block mr-2' })"
            type="primary"
            @click="() => gridApi.reload()"
          >
            {{ $t('common.search') }}
          </Button>
          <!-- 重置 -->
          <Button class="ml-2" @click="handleReset">
            <template #icon>
              <Icon icon="mdi:refresh" />
            </template>
            {{ $t('common.reset') }}
          </Button>
        </FormItem>
      </Form>
    </Card>

    <!-- 表格区域 -->
    <Card>
      <Grid>
        <template #toolbar-actions>
          <Space>
            <!-- 新增 -->
            <Button
              v-if="author.includes('新增')"
              type="primary"
              @click="handleCreate"
            >
              {{ $t('common.add') }}
            </Button>
            <!-- 导出 -->
            <Button
              v-if="author.includes('导出')"
              type="primary"
              @click="handleExport"
            >
              {{ $t('common.export') }}
            </Button>
            <!-- 打印 -->
            <Button
              v-if="author.includes('打印')"
              type="primary"
              @click="handlePrint"
            >
              {{ $t('SMTmanagement.print') }}
            </Button>
            <!-- 正序 -->
            <Button type="primary" @click="handleAsc">
              {{ $t('SMTmanagement.ascending') }}
            </Button>
            <!-- 反序 -->
            <Button type="primary" @click="handleDesc">
              {{ $t('SMTmanagement.descending') }}
            </Button>
            <!-- 上传 -->
            <Upload
              v-if="author.includes('编辑')"
              v-model:file-list="fileList"
              :action="action"
              :headers="headers"
              :show-upload-list="false"
              name="file"
              @change="handleUploadChange"
            >
              <Button type="primary">
                {{ $t('SMTmanagement.upload') }}
              </Button>
            </Upload>
            <!-- 模板下载 -->
            <Button
              v-if="author.includes('编辑')"
              type="primary"
              @click="handleDownloadTemplate"
            >
              {{ $t('SMTmanagement.templateDownload') }}
            </Button>
          </Space>
        </template>

        <!-- 操作时间 -->
        <template #updateTimeSlot="{ row }">
          <span>{{
            row.updateTime == null ? row.createTime : row.updateTime
          }}</span>
        </template>

        <!-- 状态 -->
        <template #statusSlot="{ row }">
          <span>{{
            row.status === 1
              ? $t('SMTmanagement.statusProduction')
              : row.status === 2
                ? $t('SMTmanagement.statusInProgress')
                : row.status === 3
                  ? $t('SMTmanagement.statusCompleted')
                  : row.status === 10
                    ? $t('SMTmanagement.statusEnded')
                    : '-'
          }}</span>
        </template>

        <!-- 操作列 -->
        <template #action="{ row }">
          <!-- 编辑 -->
          <Tooltip v-if="author.includes('编辑')">
            <template #title>{{ $t('common.edit') }}</template>
            <Button type="link" @click="handleUpdate(row)">
              <Icon
                icon="mdi:edit-outline"
                class="inline-block align-middle text-2xl"
              />
            </Button>
          </Tooltip>
          <!-- 删除 -->
          <Tooltip v-if="author.includes('删除')">
            <template #title>{{ $t('common.delete') }}</template>
            <Popconfirm
              :cancel-text="$t('common.cancel')"
              :ok-text="$t('common.confirm')"
              :title="$t('SMTmanagement.deleteConfirm')"
              @confirm="handleDelete(row)"
            >
              <Button danger type="link">
                <Icon
                  icon="mdi-light:delete"
                  class="inline-block align-middle text-2xl"
                />
              </Button>
            </Popconfirm>
          </Tooltip>
          <!-- 条码打印 -->
          <!-- <Tooltip v-if="author.includes('条码打印')">
            <template #title>{{ $t('SMTmanagement.barcodePrint') }}</template>
            <Button type="link" @click="handleBarcodePrint(row)">
              <Icon
                icon="mdi:printer"
                class="inline-block align-middle text-2xl"
              />
            </Button>
          </Tooltip> -->
          <!-- 修改时间 -->
          <!-- <Tooltip v-if="author.includes('修改时间')">
            <template #title>{{ $t('SMTmanagement.changeTime') }}</template>
            <Button type="link" @click="handleTimeChange(row)">
              <Icon
                icon="mdi:calendar-clock"
                class="inline-block align-middle text-2xl"
              />
            </Button>
          </Tooltip> -->
          <!-- 结束上报 -->
          <Tooltip v-if="author.includes('编辑') && row.status === 2">
            <template #title>{{ $t('SMTmanagement.outputReport') }}</template>
            <Button type="link" @click="handleOutputReport(row)">
              <Icon
                icon="mdi:file-document-edit-outline"
                class="inline-block align-middle text-2xl"
              />
            </Button>
          </Tooltip>
          <!-- 结束工单 -->
          <Tooltip v-if="author.includes('编辑') && row.status === 2">
            <template #title>{{ $t('SMTmanagement.endWorkOrder') }}</template>
            <Popconfirm
              :cancel-text="$t('common.cancel')"
              :ok-text="$t('common.confirm')"
              :title="$t('SMTmanagement.endWorkOrderConfirm')"
              @confirm="handleEndWorkOrder(row)"
            >
              <Button type="link">
                <Icon
                  icon="mdi:stop-circle-outline"
                  class="inline-block align-middle text-2xl"
                />
              </Button>
            </Popconfirm>
          </Tooltip>
        </template>
      </Grid>
    </Card>

    <!-- 工单抽屉 -->
    <WorkSheetDrawer
      ref="workSheetDrawerRef"
      @refresh="() => gridApi.reload()"
    />
    <!-- 结束上报抽屉 -->
    <OutputReportDrawer
      ref="outputReportDrawerRef"
      @refresh="() => gridApi.reload()"
    />
  </Page>
</template>
