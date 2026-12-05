<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { h, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiSearch, MdiUpdate } from '@vben/icons';

import {
  Button,
  Card,
  Form,
  FormItem,
  Input,
  RangePicker,
  Select,
  Tooltip,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { listWorkstationType, queryWorksheetState } from '#/api';
import { $t } from '#/locales';
import { queryAuth } from '#/util';
import Reverse from '#/util/component/reverse.vue';
import { formatThousands } from '#/util/formatter-util';

// 路由信息
const route = useRoute();

// region 表格操作

const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    {
      field: 'worksheetCode',
      title: $t('packagingAndInventoryReversal.worksheetCode'),
      minWidth: 190,
    },
    {
      field: 'workstationCode',
      title: $t('packagingAndInventoryReversal.workstationCode'),
      minWidth: 150,
    },
    {
      field: 'productCode',
      title: $t('packagingAndInventoryReversal.productCode'),
      minWidth: 150,
    },
    {
      field: 'productName',
      title: $t('packagingAndInventoryReversal.productName'),
      minWidth: 150,
    },
    {
      field: 'planDateStart',
      title: $t('packagingAndInventoryReversal.planStartTime'),
      minWidth: 150,
    },
    {
      field: 'workSheetPlanNumber',
      title: $t('packagingAndInventoryReversal.planNumber'),
      minWidth: 150,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'workSheetFinishNumber',
      title: $t('packagingAndInventoryReversal.completedQuantity'),
      minWidth: 180,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'planDateEnd',
      title: $t('packagingAndInventoryReversal.estimatedCompletionTime'),
      minWidth: 150,
    },
    {
      field: 'unit',
      title: $t('packagingAndInventoryReversal.unit'),
      minWidth: 150,
    },
    {
      field: 'state',
      fixed: 'right',
      slots: { default: 'workOrderStatus' },
      title: $t('packagingAndInventoryReversal.workOrderStatus'),
      minWidth: 150,
    },
    {
      field: 'reportState',
      fixed: 'right',
      slots: { default: 'reportTheWorkStatus' },
      title: $t('packagingAndInventoryReversal.reportStatus'),
      minWidth: 150,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('packagingAndInventoryReversal.action'),
      minWidth: 120,
    },
  ],
  height: 500,
  stripe: true,
  sortConfig: {
    multiple: true,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        return await queryData({
          page: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  toolbarConfig: {
    custom: true,
    // import: true,
    // export: true,
    refresh: true,
    zoom: true,
  },
};

const gridEvents: VxeGridListeners<any> = {
  /* cellClick: ({ row }) => {
    message.info(`cell-click: ${row.name}`);
  },*/
};

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents, gridOptions });

/**
 * 获取状态的中文描述
 * @param state 状态编码
 */
function getStatusText(state: number) {
  switch (state) {
    case -1: {
      return $t('packagingAndInventoryReversal.notProduced');
    }
    case 1: {
      return $t('packagingAndInventoryReversal.inProduction');
    }
    case 2: {
      return $t('packagingAndInventoryReversal.productionCompleted');
    }
    case 3: {
      return $t('packagingAndInventoryReversal.productionPaused');
    }
    default: {
      return $t('packagingAndInventoryReversal.undefinedStatus');
    }
  }
}
/**
 * 获取报工状态的中文描述
 * @param state 状态编码
 */
function getReportStateText(state: number) {
  switch (state) {
    case 1: {
      return $t('packagingAndInventoryReversal.notReported');
    }
    case 2: {
      return $t('packagingAndInventoryReversal.reported');
    }
    default: {
      return $t('packagingAndInventoryReversal.undefinedStatus');
    }
  }
}

// endregion

// region 冲销
const reverseRef = ref();

function showEdit(row: any) {
  reverseRef.value.open({
    row,
    type: 1,
  });
}
// endregion

// region 查询数据
// 查询参数
const queryParams = ref({
  // 查询时间
  searchTime: [] as any,
  // 产品编号
  productCode: '',
  // 产品名称
  productName: '',
  // 工单号
  worksheetCode: '',
  // 类型
  workstationType: 1,
  // 工单状态
  state: '',
  // 工单报工状态
  reportState: '',
});

// 工作站类别
const workstationTypes = ref<any>([]);
// 查询工作站类别
function queryType() {
  listWorkstationType().then((data) => {
    workstationTypes.value = data;
    queryParams.value.workstationType = data[0].value;
    gridApi.reload();
  });
}
/**
 * 状态类型
 */
const statusTypes = ref([
  {
    label: $t('packagingAndInventoryReversal.notProduced'),
    value: -1,
  },
  {
    label: $t('packagingAndInventoryReversal.inProduction'),
    value: 1,
  },
  {
    label: $t('packagingAndInventoryReversal.productionCompleted'),
    value: 2,
  },
  {
    label: $t('packagingAndInventoryReversal.productionPaused'),
    value: 3,
  },
]);
/**
 * 报工状态类型
 */
const reportStatusTypes = ref([
  {
    label: $t('packagingAndInventoryReversal.notReported'),
    value: 1,
  },
  {
    label: $t('packagingAndInventoryReversal.reported'),
    value: 2,
  },
]);

/**
 * 查询数据
 * 这个函数用于向服务器发送请求，获取用户列表数据，并更新前端的数据显示和分页信息。
 */
function queryData({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    const params: any = { ...queryParams.value };
    if (params.searchTime && params.searchTime.length === 2) {
      params.startTime = params.searchTime[0].format('YYYY-MM-DD');
      params.endTime = params.searchTime[1].format('YYYY-MM-DD');
      params.searchTime = undefined;
    }
    if (params.workstationType) {
      queryWorksheetState({
        ...params, // 展开 queryParams.value 对象，包含所有查询参数。
        pageNum: page, // 当前页码。
        pageSize, // 每页显示的数据条数。
      })
        .then(({ total, list }) => {
          // 处理 queryWorkstation 函数返回的 Promise，获取总条数和数据列表。
          resolve({
            total,
            items: list,
          });
        })
        .catch((error) => {
          reject(error);
        });
    } else {
      resolve({
        total: 0,
        items: [],
      });
    }
  });
}

// endregion

// region 权限查询
// 当前页面按钮权限列表
const author = ref<string[]>([]);

// endregion

// region 初始化

onMounted(() => {
  // 查询权限
  queryAuth(route.meta.code as string).then((data) => {
    author.value = data;
  });

  queryType();
});

// endregion
</script>

<template>
  <Page>
    <!-- region 搜索 -->
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <!-- 类别 -->
        <FormItem
          :label="$t('workOrderStatusQuery.workstationType')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.workstationType"
            :options="workstationTypes"
            class="!w-64"
          />
        </FormItem>
        <!-- 产品编号 -->
        <FormItem
          :label="$t('workOrderStatusQuery.queryTime')"
          style="margin-bottom: 1em"
        >
          <RangePicker v-model:value="queryParams.searchTime" />
        </FormItem>
        <!-- 产品编号 -->
        <FormItem
          :label="$t('workOrderStatusQuery.productNumber')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.productCode" />
        </FormItem>

        <!-- 产品名称 -->
        <FormItem
          :label="$t('workOrderStatusQuery.productName')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.productName" />
        </FormItem>

        <!-- 工单号 -->
        <FormItem
          :label="$t('workOrderStatusQuery.workOrderNumber')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.worksheetCode" />
        </FormItem>

        <!-- 工单状态 -->
        <FormItem
          :label="$t('workOrderStatusQuery.workOrderStatus')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.state"
            :options="statusTypes"
            class="!w-64"
            allow-clear
          />
        </FormItem>
        <!-- 工单报工状态 -->
        <FormItem
          :label="$t('workOrderStatusQuery.reportTheWorkStatus')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.reportState"
            :options="reportStatusTypes"
            class="!w-64"
            allow-clear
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
        </FormItem>
      </Form>
    </Card>
    <!-- endregion -->

    <!-- region 表格主体 -->
    <Card>
      <Grid>
        <template #toolbar-tools></template>
        <template #workOrderStatus="{ row }">
          <span> {{ getStatusText(row.state) }} </span>
        </template>
        <template #reportTheWorkStatus="{ row }">
          <span>{{ getReportStateText(row.reportState) }}</span>
        </template>

        <template #action="{ row }">
          <!-- 冲红 -->
          <Tooltip>
            <template #title>
              {{ $t('common.chargeAgainst') }}
            </template>
            <Button
              :icon="h(MdiUpdate, { class: 'inline-block size-6' })"
              :loading="row.loading"
              class="mr-4"
              type="link"
              @click="showEdit(row)"
              v-if="author.includes('冲销')"
            />
          </Tooltip>
        </template>
      </Grid>
    </Card>
    <!-- endregion -->
    <Reverse ref="reverseRef" />
  </Page>
</template>

<style scoped></style>
