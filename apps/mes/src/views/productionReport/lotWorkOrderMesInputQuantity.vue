<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page } from '@vben/common-ui';

import {
  Button,
  Card,
  DatePicker,
  Form,
  FormItem,
  Input,
  Select,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  getLotWorkSheets,
  getMesInputQuantityList,
  searchSubLineByProcessType,
} from '#/api';
import { $t } from '#/locales';
import { formatThousands } from '#/util/formatter-util';

/** 指示日期默认值：当前日期（yyyy-MM-dd） */
const DEFAULT_PLAN_DATE = () => dayjs().format('YYYY-MM-DD');

// ========== 查询参数（上方查询区域，作用于中间工单表格） ==========
const queryParams = ref<any>({
  lineCode: '',
  // 工序默认混合水
  processType: 1,
  endTime: DEFAULT_PLAN_DATE(),
  productCode: '',
});

// ========== 下拉选项 ==========
/** 工序：1 混合水，2 混合mix，6 无重力搅拌，4 包装，5 蔬菜包装 */
const processTypeOptions = [
  { label: $t('lotWorkOrderMesInputQuantity.processTypeMixedWater'), value: 1 },
  { label: $t('lotWorkOrderMesInputQuantity.processTypeMixedMix'), value: 2 },
  {
    label: $t('lotWorkOrderMesInputQuantity.processTypeGravityFree'),
    value: 6,
  },
  {
    label: $t('lotWorkOrderMesInputQuantity.processTypePackaging'),
    value: 4,
  },
  {
    label: $t('lotWorkOrderMesInputQuantity.processTypeVegetablePackaging'),
    value: 5,
  },
];

/** 产线编号下拉选项（选择工序后按工序查询） */
const lineCodeOptions = ref<any[]>([]);

/**
 * 工序变更处理：清空已选产线，按新工序重新查询子产线下拉选项
 * （label: subLineName(subLineCode)，value: subLineCode）；工序被清空时同时清空选项
 * @param {number | undefined} val - 变更后的工序值，清空时为 undefined
 * @returns {void} 无返回值
 * @since 2026-11-18 00:00:00
 */
function handleProcessTypeChange(val: any) {
  queryParams.value.lineCode = '';
  lineCodeOptions.value = [];
  if (val !== null && val !== undefined) {
    searchSubLineByProcessType(val)
      .then((res: any) => {
        lineCodeOptions.value = (res ?? []).map((item: any) => ({
          label: `${item.subLineName}(${item.subLineCode})`,
          value: item.subLineCode,
        }));
      })
      .catch(() => {
        lineCodeOptions.value = [];
      });
  }
}

// ========== 中间表格：工单列表（单选） ==========
const workSheetGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  radioConfig: { trigger: 'row', highlight: true },
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      title: $t('lotWorkOrderMesInputQuantity.lotCode'),
      field: 'lotCode',
      minWidth: 160,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.productName'),
      field: 'productName',
      minWidth: 160,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.productCode'),
      field: 'productCode',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.lineName'),
      field: 'lineName',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.lineCode'),
      field: 'lineCode',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.batch'),
      field: 'batch',
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ],
  height: 360,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
    pageSizes: [10, 20, 50, 100],
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }: any) => {
        return await queryWorkSheets({
          pageNum: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  rowConfig: { keyField: 'id' },
  showOverflow: 'tooltip',
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const workSheetGridEvents: VxeGridListeners<any> = {
  radioChange: ({ row }: any) => {
    // 单选工单后，记录选中行 id/工序/产线编号，重新查询下方物料投入明细
    selectedWorkSheetId.value = row?.id ?? undefined;
    selectedProcessType.value = row?.processType ?? undefined;
    // selectedLineCode.value = row?.lineCode ?? undefined;
    selectedLineCode.value = queryParams.value.lineCode ?? undefined;
    detailGridApi?.reload();
  },
};

const [WorkSheetGrid, workSheetGridApi] = useVbenVxeGrid({
  gridEvents: workSheetGridEvents,
  gridOptions: workSheetGridOptions,
});

/**
 * 查询工单列表（按 lot 分页查询）。
 */
function queryWorkSheets({ pageNum, pageSize }: any) {
  return new Promise((resolve) => {
    const query = queryParams.value;
    const params: any = {
      lineCode: query.lineCode || undefined,
      processType: query.processType,
      endTime: query.endTime || undefined,
      productCode: query.productCode || undefined,
      pageNum,
      pageSize,
    };
    getLotWorkSheets(params)
      .then(({ total, list }: any) => {
        resolve({
          total: total || 0,
          items: list || [],
        });
      })
      .catch(() => {
        resolve({ total: 0, items: [] });
      });
  });
}

// ========== 最下方表格：物料投入明细（仅展示） ==========
/** 中间表格单选的工单 id，作为明细查询条件 */
const selectedWorkSheetId = ref<number | undefined>(undefined);
/** 单选行的工序，作为明细查询条件 */
const selectedProcessType = ref<number | undefined>(undefined);
/** 单选行的产线编号，作为明细查询条件 */
const selectedLineCode = ref<string | undefined>(undefined);

const detailGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    {
      title: $t('lotWorkOrderMesInputQuantity.orddat'),
      field: 'orddat',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.wareky'),
      field: 'wareky',
      minWidth: 100,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.skukey'),
      field: 'skukey',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.qtyord'),
      field: 'qtyord',
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.uomkey'),
      field: 'uomkey',
      minWidth: 80,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.swerks'),
      field: 'swerks',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.slgort'),
      field: 'slgort',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.gift'),
      field: 'gift',
      minWidth: 130,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.orderCs'),
      field: 'orderCs',
      minWidth: 110,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.trnuid'),
      field: 'trnuid',
      minWidth: 140,
    },
    {
      title: $t('lotWorkOrderMesInputQuantity.matnr'),
      field: 'matnr',
      minWidth: 130,
    },
  ],
  height: 300,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
    pageSizes: [10, 20, 50, 100],
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }: any) => {
        return await queryDetails({
          pageNum: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  showOverflow: 'tooltip',
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [DetailGrid, detailGridApi] = useVbenVxeGrid({
  gridOptions: detailGridOptions,
});

/**
 * 查询当前选中工单的物料投入明细（分页），allocQty 不展示。
 */
function queryDetails({ pageNum, pageSize }: any) {
  if (
    selectedWorkSheetId.value === null ||
    selectedWorkSheetId.value === undefined
  ) {
    return Promise.resolve({ items: [], total: 0 });
  }
  return new Promise((resolve) => {
    getMesInputQuantityList({
      lotId: selectedWorkSheetId.value,
      processType: selectedProcessType.value,
      lineCode: selectedLineCode.value,
      pageNum,
      pageSize,
    })
      .then(({ total, list }: any) => {
        resolve({
          total: total || 0,
          items: list || [],
        });
      })
      .catch(() => {
        resolve({ total: 0, items: [] });
      });
  });
}

// ========== 查询 / 重置 ==========
function handleSearch() {
  // 查询条件变化后清空选中工单，明细同步清空
  clearSelection();
  workSheetGridApi.reload();
}

function handleReset() {
  queryParams.value = {
    lineCode: '',
    processType: 1,
    endTime: DEFAULT_PLAN_DATE(),
    productCode: '',
  };
  clearSelection();
  workSheetGridApi.reload();
}

/** 清空中间表格选中工单与下方明细 */
function clearSelection() {
  selectedWorkSheetId.value = undefined;
  selectedProcessType.value = undefined;
  selectedLineCode.value = undefined;
  workSheetGridApi.grid?.clearRadioRow();
  detailGridApi?.reload();
}
</script>

<template>
  <Page>
    <!-- 1. 查询区域（作用于中间工单表格） -->
    <Card class="!mb-4">
      <Form :model="queryParams" layout="inline">
        <FormItem
          :label="$t('lotWorkOrderMesInputQuantity.processType')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.processType"
            :options="processTypeOptions"
            :placeholder="
              $t('lotWorkOrderMesInputQuantity.processTypePlaceholder')
            "
            style="width: 150px"
            allow-clear
            @change="handleProcessTypeChange"
          />
        </FormItem>
        <FormItem
          :label="$t('lotWorkOrderMesInputQuantity.lineCode')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.lineCode"
            :options="lineCodeOptions"
            :placeholder="
              $t('lotWorkOrderMesInputQuantity.lineCodePlaceholder')
            "
            class="w-81!"
            allow-clear
          />
        </FormItem>
        <FormItem
          :label="$t('lotWorkOrderMesInputQuantity.endTime')"
          style="margin-bottom: 1em"
        >
          <DatePicker
            v-model:value="queryParams.endTime"
            :placeholder="$t('lotWorkOrderMesInputQuantity.endTimePlaceholder')"
            style="width: 150px"
            value-format="YYYY-MM-DD"
            allow-clear
          />
        </FormItem>
        <FormItem
          :label="$t('lotWorkOrderMesInputQuantity.productCode')"
          style="margin-bottom: 1em"
        >
          <Input
            v-model:value="queryParams.productCode"
            :placeholder="
              $t('lotWorkOrderMesInputQuantity.productCodePlaceholder')
            "
            style="width: 150px"
            allow-clear
          />
        </FormItem>
        <FormItem style="margin-bottom: 1em">
          <Button @click="handleReset">
            {{ $t('lotWorkOrderMesInputQuantity.reset') }}
          </Button>
        </FormItem>
        <FormItem style="margin-bottom: 1em">
          <Button type="primary" @click="handleSearch">
            {{ $t('lotWorkOrderMesInputQuantity.search') }}
          </Button>
        </FormItem>
      </Form>
    </Card>

    <!-- 2. 工单列表（单选，单选后联动下方明细） -->
    <Card :body-style="{ padding: '4px' }">
      <WorkSheetGrid>
        <template #toolbar-tools></template>
      </WorkSheetGrid>
    </Card>

    <!-- 3. 物料投入明细（仅展示，随上方单选联动） -->
    <Card class="mt-4!" :body-style="{ padding: '4px' }">
      <DetailGrid>
        <template #toolbar-tools></template>
      </DetailGrid>
    </Card>
  </Page>
</template>
