<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { onMounted, ref } from 'vue';

import { $t } from '@vben/locales';

import { Card, Select } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  obtainTheWorkOrderList,
  workstationListAcquisition,
} from '#/api';

/**
 * 组件的 props
 */
const props = defineProps({
  // 面板标题（当前工单 / 换型工单）
  title: {
    type: String,
    default: '',
  },
});

// 当前选中的工作站编号
const workstationCode = ref('');

// region 工作站下拉
// 工作站选项列表
const workstationOptions = ref<any[]>([]);

/**
 * 查询工作站列表
 * @since 2026-11-27
 */
function queryWorkstationList() {
  workstationListAcquisition().then((data: any[]) => {
    workstationOptions.value = data.map((item) => ({
      value: item.workstationCode,
      label: `${item.workstationName}__${item.workstationCode}`,
    }));
  });
}

/**
 * 工作站下拉筛选
 * @param input 输入值
 * @param option 选项
 * @returns 是否匹配
 * @since 2026-11-27
 */
const filterOption = (input: string, option: any) => {
  return `${option.value}&&${option.label}`
    .toLowerCase()
    .includes(input.toLowerCase());
};

/**
 * 工作站变更：重新查询工单表格
 * @since 2026-11-27
 */
function handleWorkstationChange() {
  gridApi.query();
}
// endregion

// region 工单表格
const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  // 表格单选，整行点击触发
  radioConfig: { highlight: true, trigger: 'row' },
  columns: [
    { type: 'radio', width: 50 },
    {
      title: $t('quickChange.seq'),
      type: 'seq',
      width: 50,
    },
    {
      field: 'worksheetCode',
      title: $t('quickChange.worksheetCode'),
      minWidth: 170,
    },
    {
      field: 'productCode',
      title: $t('quickChange.productCode'),
      minWidth: 130,
    },
    {
      field: 'productName',
      title: $t('quickChange.productName'),
      minWidth: 180,
    },
    {
      field: 'opInTime',
      title: $t('quickChange.opInTime'),
      minWidth: 140,
    },
    {
      field: 'processCode',
      title: $t('quickChange.processCode'),
      minWidth: 120,
    },
    {
      field: 'processName',
      title: $t('quickChange.processName'),
      minWidth: 120,
    },
    {
      field: 'finishRate',
      title: $t('quickChange.finishRate'),
      minWidth: 150,
    },
  ],
  height: 420,
  // 接口一次性返回全部工单，不分页
  pagerConfig: {
    enabled: false,
  },
  proxyConfig: {
    ajax: {
      query: async () => {
        return await queryData();
      },
    },
    page: false,
  },
  rowConfig: { keyField: 'worksheetCode' },
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: false,
  },
};

const [Grid, gridApi] = useVbenVxeGrid({
  gridOptions,
  tableTitle: props.title,
});

/**
 * 查询工单列表
 * 未选择工作站时不发起请求，返回空数据
 * @returns {Promise<{ total: number; items: any[] }>} 表格数据
 * @since 2026-11-27
 */
function queryData() {
  return new Promise<{ items: any[]; total: number }>((resolve, reject) => {
    if (!workstationCode.value) {
      resolve({ items: [], total: 0 });
      return;
    }
    obtainTheWorkOrderList({
      worksheetCode: '',
      workstationCode: workstationCode.value,
    })
      .then((data: any[]) => {
        resolve({ items: data || [], total: data?.length || 0 });
      })
      .catch((error) => {
        reject(error);
      });
  });
}
// endregion

// region 暴露方法

/**
 * 刷新表格数据
 * @since 2026-11-27
 */
function refresh() {
  gridApi.query();
}

/**
 * 获取当前选中的工单与工作站信息
 * @returns {{ worksheetCode: string; workstationCode: string }} 选中工单号与工作站编号
 * @since 2026-11-27
 */
function getSelection() {
  const record = gridApi.grid.getRadioRecord() as any;
  return {
    worksheetCode: record?.worksheetCode || '',
    workstationCode: workstationCode.value,
  };
}

/**
 * 获取当前选中的工单行
 * @returns {any} 选中行数据，未选中返回 null
 * @since 2026-11-27
 */
function getSelectedRows() {
  return gridApi.grid.getRadioRecord() as any;
}

defineExpose({
  getSelectedRows,
  getSelection,
  refresh,
});

// endregion

onMounted(() => {
  queryWorkstationList();
});
</script>

<template>
  <Card class="h-full">
    <!-- 工作站下拉 -->
    <Select
      v-model:value="workstationCode"
      :filter-option="filterOption"
      :options="workstationOptions"
      :placeholder="$t('quickChange.selectWorkstation')"
      show-search
      class="!mb-3 !w-full"
      @change="handleWorkstationChange"
    />
    <!-- 工单表格 -->
    <Grid />
  </Card>
</template>
