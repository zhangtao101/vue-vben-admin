<script lang="ts" setup>
/**
 * SMT产品生产情况一览页面
 * 用于查看月度汇总和产品汇总
 * 功能包括：月度汇总查询、产品汇总查询、查看报工明细、导出数据
 */
import type { VxeGridProps } from '#/adapter/vxe-table';

import { onMounted, reactive, ref } from 'vue';

import { Page } from '@vben/common-ui';

import { $t } from '#/locales';

/* eslint-disable perfectionist/sort-imports */

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  DatePicker,
  Drawer,
  Form,
  FormItem,
  Input,
  message,
  Select,
  SelectOption,
  Space,
  TabPane,
  Tabs,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';

import {
  fetchProcessByWorkstation,
  fetchWorkstationDropdownList,
  manList,
  mouthExelect,
  poolExect,
  poolList,
  productionMonthList,
  tan_pltyExect,
} from '#/api';

// region 月度汇总表格配置

/**
 * 月度汇总表格配置
 * 动态列，根据月份天数生成
 */
const monthColumns = ref<any[]>([]);
const monthGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: monthColumns.value,
  data: [],
  height: 300,
  pagerConfig: {
    enabled: false,
  },
  showOverflow: 'tooltip',
  stripe: true,
};

const [MonthGrid, monthGridApi] = useVbenVxeGrid({
  gridOptions: monthGridOptions,
});

// endregion 月度汇总表格配置

// region 产品汇总表格配置

/**
 * 产品汇总表格配置
 * 动态列，根据月份天数生成
 */
const productColumns = ref<any[]>([]);
const productGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: productColumns.value,
  height: 300,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
    pageSizes: [10, 20, 50],
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        return await handleProductQuery({
          page: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  showOverflow: 'tooltip',
  stripe: true,
};

const [ProductGrid, productGridApi] = useVbenVxeGrid({
  gridOptions: productGridOptions,
});

// endregion 产品汇总表格配置

// region 报工明细表格配置

/**
 * 报工明细表格配置
 */
const detailColumns: any[] = [
  { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
  { field: 'workstationName', title: $t('completedWorkOrderDetails.workstationName'), minWidth: 100 },
  { field: 'processName', title: $t('SMTPlantAdd.processName'), minWidth: 200 },
  { field: 'workSheetCode', title: $t('SMTPlantAdd.workSheetCode'), minWidth: 150 },
  { field: 'productCode', title: $t('completedWorkOrderDetails.productCode'), minWidth: 120 },
  { field: 'productName', title: $t('SMTPlantAdd.productName'), minWidth: 200 },
  { field: 'partCode', title: $t('SMTPlantAdd.partCode'), minWidth: 120 },
  { field: 'partName', title: $t('SMTPlantAdd.partName'), minWidth: 200 },
  {
    field: 'partOrProduct',
    slots: { default: 'partOrProduct' },
    title: $t('SMTPlantAdd.partOrProduct'),
    minWidth: 80,
  },
  { field: 'planDateStart', title: $t('SMTPlantAdd.planDateStart'), minWidth: 150 },
  { field: 'workSheetPlanNumber', title: $t('SMTPlantAdd.workSheetPlanNumber'), minWidth: 80 },
  { field: 'qualityNumber', title: $t('completedWorkOrderDetails.qualityNumber'), minWidth: 80 },
  { field: 'unqualityNumber', title: $t('completedWorkOrderDetails.unqualityNumber'), minWidth: 80 },
  { field: 'reportNumber', title: $t('SMTPlantAdd.reportNumber'), minWidth: 80 },
  { field: 'personTime', title: $t('SMTPlantAdd.personTime'), minWidth: 80 },
  { field: 'equipTime', title: $t('SMTPlantAdd.equipTime'), minWidth: 80 },
  { field: 'partPlanCode', title: $t('SMTPlantAdd.partPlanCode'), minWidth: 150 },
  { field: 'partPlanNumber', title: $t('SMTPlantAdd.partPlanNumber'), minWidth: 120 },
  { field: 'productPlanCode', title: $t('SMTPlantAdd.productPlanCode'), minWidth: 120 },
  { field: 'reportTime', title: $t('completedWorkOrderDetails.reportTime'), minWidth: 150 },
  { field: 'reportUser', title: $t('completedWorkOrderDetails.reportUser'), minWidth: 100 },
  { field: 'createTime', title: $t('SMTPlantAdd.createTime'), minWidth: 150 },
];

const detailGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: detailColumns,
  data: [],
  height: 500,
  pagerConfig: {
    enabled: false,
    pageSize: 20,
    pageSizes: [10, 20, 50],
  },
  showOverflow: 'tooltip',
  stripe: true,
};

const [DetailGrid, detailGridApi] = useVbenVxeGrid({
  gridOptions: detailGridOptions,
});

// endregion 报工明细表格配置

// region 状态定义

const tableShow = ref(false);
const detailShow = ref(false);
const activeTab = ref<string>('second');

// 部件/产品选项
const productOptions = [
  { value: '1', label: $t('SMTPlantAdd.part') },
  { value: '2', label: $t('SMTPlantAdd.product') },
];

// 查询表单
const listQuery = reactive({
  pageNum: 1,
  pageSize: 10,
  month: undefined as string | undefined,
  workstationCode: undefined as string | undefined,
  bindingId: undefined as number | undefined,
  partName: undefined as string | undefined,
  isPartOrProduct: undefined as string | undefined,
  workShop: 1,
});

// 详情查询表单
const detailQuery = reactive({
  month: undefined as string | undefined,
  day: undefined as string | undefined,
  bindingId: undefined as number | undefined,
  workstationCode: undefined as string | undefined,
  partName: undefined as string | undefined,
  partCode: undefined as string | undefined,
  partOrProduct: undefined as string | undefined,
  produceWorkshop: 1,
  pageNum: 1,
  pageSize: 20,
});

// 当前点击的字段
const currentField = ref<string>('');

// 工作站列表和工序列表
const workstationList = ref<any[]>([]);
const processList = ref<any[]>([]);

// 表单验证规则
const rules: any = {
  month: [{ required: true, message: $t('SMTPlantAdd.pleaseSelectMonth'), trigger: 'change' }],
  bindingId: [
    { required: false, message: $t('SMTPlantAdd.pleaseSelectProcess'), trigger: 'change' },
  ],
};

// endregion 状态定义

// region 方法定义

/**
 * 获取默认月份
 */
function getDefaultMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  listQuery.month = `${y}-${m}`;
}

/**
 * 查询工作站列表
 *
 * @since 2026-09-20
 */
function getWorkstationList() {
  fetchWorkstationDropdownList()
    .then((data: any) => {
      workstationList.value = data;
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.getWorkstationListFailed'));
    });
}

/**
 * 工作站变更，清空已选工序并按工作站编号重新加载工序列表
 *
 * @since 2026-09-20
 */
function handleWorkstationChange() {
  listQuery.bindingId = undefined;
  processList.value = [];

  if (!listQuery.workstationCode) {
    return;
  }

  fetchProcessByWorkstation(listQuery.workstationCode)
    .then((data: any) => {
      processList.value = data;
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.getProcessListFailed'));
    });
}

/**
 * 查询月度汇总
 * 调用生产情况一览月汇总接口，按返回的 column 动态生成列
 */
function loadMonthData() {
  // 该接口车间参数名为 workshope，与列表查询的 workShop 不同，这里做一次映射
  productionMonthList({ ...listQuery, workshope: listQuery.workShop })
    .then((data: any) => {
      // 动态生成列
      const columns = data.column || [];
      const cols: any[] = [{ field: 'node1', title: '', width: 80 }];

      columns.forEach((col: any) => {
        if (col.prop === 'sum') {
          cols.push({
            field: col.prop,
            title: col.label,
            minWidth: 80,
          });
        } else {
          cols.push({
            field: col.prop,
            title: col.label.slice(8, 10),
            minWidth: 80,
          });
        }
      });

      monthColumns.value = cols;
      // 更新列配置并重新加载数据
      monthGridApi.grid.loadColumn(cols);
      // 月度汇总只有一行数据（总计）
      const result = data.result || {};
      result.node1 = $t('SMTPlantAdd.total');
      monthGridApi.grid.reloadData([data.result]);
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.loadMonthDataFailed'));
    });
}

/**
 * 查询产品汇总
 */
function handleProductQuery({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    const params = {
      ...listQuery,
      pageNum: page,
      pageSize,
    };
    poolList(params)
      .then(({ total, result, column }) => {
        // 动态生成列
        const cols: any[] = [
          { field: 'part_name', title: $t('SMTPlantAdd.partName'), minWidth: 240 },
          { field: 'part_or_product', title: $t('SMTPlantAdd.partOrProduct'), minWidth: 120 },
          { field: 'part_code', title: $t('SMTPlantAdd.partCode'), minWidth: 120 },
        ];

        column.forEach((col: any) => {
          if (col.prop === 'sum') {
            cols.push({
              field: col.prop,
              title: col.label,
              minWidth: 80,
              slots: { default: 'sum' },
            });
          } else if (
            !['part_code', 'part_name', 'part_or_product'].includes(col.prop)
          ) {
            cols.push({
              field: col.prop,
              title: col.label.slice(8, 10),
              minWidth: 80,
              slots: { default: 'dayCell' },
            });
          }
        });

        productColumns.value = cols;
        // 更新列配置
        productGridApi.grid.loadColumn(cols);

        resolve({
          total,
          items: result,
        });
      })
      .catch((error) => {
        reject(error);
      });
  });
}

/**
 * 查询
 */
function handleSearch() {
  if (!listQuery.month) {
    message.warning($t('SMTPlantAdd.pleaseSelectMonth'));
    return;
  }
  // if (!listQuery.bindingId) {
  //   message.warning($t('SMTPlantAdd.pleaseSelectProcess'));
  //   return;
  // }
  tableShow.value = true;
  loadMonthData();
  productGridApi.reload();
}

/**
 * 导出月度汇总
 */
function handleExportMonth() {
  mouthExelect(listQuery)
    .then((url: any) => {
      window.open(url);
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.exportFailed'));
    });
}

/**
 * 导出产品汇总
 */
function handleExportProduct() {
  const params = {
    month: listQuery.month,
    bindingId: listQuery.bindingId,
    workstationCode: listQuery.workstationCode,
    partName: listQuery.partName,
    isPartOrProduct: listQuery.isPartOrProduct,
    workShop: 1,
  };
  poolExect(params)
    .then((url: any) => {
      window.open(url);
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.exportFailed'));
    });
}

/**
 * 查看报工明细
 */
function handleDetail(row: any, prop: string) {
  currentField.value = prop;

  if (prop === 'sum') {
    detailQuery.month = listQuery.month;
    detailQuery.day = undefined;
  } else {
    detailQuery.month = prop.slice(0, 7);
    detailQuery.day = prop.slice(8, 10);
  }

  detailQuery.bindingId = listQuery.bindingId;
  detailQuery.workstationCode = listQuery.workstationCode;
  detailQuery.partName = row.part_name;
  detailQuery.partCode = row.part_code;
  detailQuery.partOrProduct = listQuery.isPartOrProduct;

  detailShow.value = true;
  loadDetailData();
}

/**
 * Tab 切换
 */
function handleTabChange(key: number | string) {
  activeTab.value = String(key);
}

/**
 * 加载报工明细数据
 */
function loadDetailData() {
  manList(detailQuery)
    .then((data: any) => {
      detailGridApi.grid.reloadData(data.list);
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.loadDetailDataFailed'));
    });
}

/**
 * 导出报工明细
 */
function handleExportDetail() {
  tan_pltyExect(detailQuery)
    .then((url: any) => {
      window.open(url);
    })
    .catch((error: any) => {
      message.error(error.message || $t('SMTPlantAdd.exportFailed'));
    });
}

/**
 * 分页变更
 */
function handlePageChange({ currentPage, pageSize }: any) {
  detailQuery.pageNum = currentPage;
  detailQuery.pageSize = pageSize;
  loadDetailData();
}

// endregion 方法定义

// region 生命周期

onMounted(() => {
  getDefaultMonth();
  getWorkstationList();
});

// endregion 生命周期
</script>

<template>
  <Page content-class="SMTgeneral">
    <!-- 查询表单 -->
    <Card>
      <Form :model="listQuery" :rules="rules" layout="inline">
        <FormItem :label="$t('SMTPlantAdd.selectMonth')" name="month" class="!my-2">
          <DatePicker
            v-model:value="listQuery.month"
            picker="month"
            :placeholder="$t('SMTPlantAdd.selectMonth')"
            format="YYYY-MM"
            value-format="YYYY-MM"
            style="width: 200px"
          />
        </FormItem>
        <FormItem :label="$t('SMTPlantAdd.workstation')" name="workstationCode" class="!my-2">
          <Select
            v-model:value="listQuery.workstationCode"
            :placeholder="$t('SMTPlantAdd.pleaseSelect')"
            class="!w-48"
            @change="handleWorkstationChange"
          >
            <SelectOption
              v-for="item in workstationList"
              :key="item.workstationCode"
              :value="item.workstationCode"
            >
              {{ item.workstationName }}
            </SelectOption>
          </Select>
        </FormItem>
        <FormItem :label="$t('SMTPlantAdd.process')" name="bindingId" class="!my-2">
          <Select
            v-model:value="listQuery.bindingId"
            :disabled="!listQuery.workstationCode"
            :placeholder="$t('SMTPlantAdd.pleaseSelectWorkstation')"
            class="!w-48"
          >
            <SelectOption
              v-for="item in processList"
              :key="item.bindingId"
              :value="item.bindingId"
            >
              {{ item.processName }}
            </SelectOption>
          </Select>
        </FormItem>
        <FormItem :label="$t('SMTPlantAdd.partNameQuery')" class="!my-2">
          <Input
            v-model:value="listQuery.partName"
            allow-clear
            :placeholder="$t('SMTPlantAdd.pleaseInputPartName')"
            class="!w-48"
          />
        </FormItem>
        <FormItem :label="$t('SMTPlantAdd.partOrProductQuery')" class="!my-2">
          <Select
            v-model:value="listQuery.isPartOrProduct"
            allow-clear
            :placeholder="$t('SMTPlantAdd.pleaseSelect')"
            class="!w-48"
          >
            <SelectOption
              v-for="item in productOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </SelectOption>
          </Select>
        </FormItem>
        <FormItem>
          <Space>
            <Button type="primary" @click="handleSearch">
              <Icon icon="mdi:search" class="mr-1" />
              {{ $t('SMTPlantAdd.query') }}
            </Button>
          </Space>
        </FormItem>
      </Form>
    </Card>

    <!-- 月度汇总表格 -->
    <Card v-show="tableShow" style="margin-top: 16px">
      <div class="flex items-center justify-between !mb-4">
        <h3 class="text-xl font-bold">{{ $t('SMTPlantAdd.monthlySummary') }}</h3>
        <Button type="primary" @click="handleExportMonth">
          <Icon icon="mdi:export" class="mr-1" />
          {{ $t('SMTPlantAdd.export') }}
        </Button>
      </div>
      <MonthGrid />
    </Card>

    <!-- 产品汇总表格 -->
    <Card v-show="tableShow" style="margin-top: 16px">
      <div class="flex items-center justify-between !mb-4">
        <h3 class="text-xl font-bold">{{ $t('SMTPlantAdd.productSummary') }}</h3>
        <Button type="primary" @click="handleExportProduct">
          <Icon icon="mdi:export" class="mr-1" />
          {{ $t('SMTPlantAdd.export') }}
        </Button>
      </div>
      <ProductGrid>
        <template #toolbar-tools></template>
        <template #sum="{ row }">
          <span
            class="cursor-pointer text-blue-500 underline"
            @click="handleDetail(row, 'sum')"
          >
            {{ row.sum }}
          </span>
        </template>
        <template #dayCell="{ row, column }">
          <span
            class="cursor-pointer text-blue-500 underline"
            @click="handleDetail(row, column.field)"
          >
            {{ row[column.field] }}
          </span>
        </template>
      </ProductGrid>
    </Card>

    <!-- 报工明细弹窗 -->
    <Drawer
      v-model:open="detailShow"
      :footer-style="{ textAlign: 'right' }"
      :mask-closable="false"
      :title="$t('SMTPlantAdd.reportDetails')"
      width="90%"
    >
      <Button
        type="primary"
        style="margin-bottom: 16px"
        @click="handleExportDetail"
      >
        <Icon icon="mdi:export" class="mr-1" />
        {{ $t('SMTPlantAdd.export') }}
      </Button>
      <Tabs v-model:active-key="activeTab" @change="handleTabChange">
        <TabPane key="second" :tab="$t('SMTPlantAdd.manualReport')">
          <DetailGrid @page-change="handlePageChange">
            <template #partOrProduct="{ row }">
              <span>{{
                row.partOrProduct === 1
                  ? $t('SMTPlantAdd.part')
                  : row.partOrProduct === 2
                    ? $t('SMTPlantAdd.product')
                    : ''
              }}</span>
            </template>
          </DetailGrid>
        </TabPane>
      </Tabs>
    </Drawer>
  </Page>
</template>

<style scoped>
.SMTgeneral :deep(.vxe-grid) {
  font-size: 14px;
}
</style>
