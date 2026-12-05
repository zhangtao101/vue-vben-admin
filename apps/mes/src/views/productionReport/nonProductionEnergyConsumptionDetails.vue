<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { h, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiEditOutline, MdiSearch } from '@vben/icons';

import {
  Button,
  Card,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Radio,
  RadioGroup,
  RangePicker,
  Select,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  getExcelPathFSCEnergyConsumption,
  getFSCEnergyConsumption,
  getFSCErrorName,
  updateFSCEnergyConsumption,
  viewNonProductionEnergyConsumptionDetails,
} from '#/api';
import { $t } from '#/locales';
import { queryAuth } from '#/util';
import { formatThousands } from '#/util/formatter-util';

// 路由信息
const route = useRoute();

// region 表格操作

const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    {
      title: $t('page.common.serialNumber'),
      type: 'seq',
      field: 'seq',
      width: 50,
    },
    { field: 'taskCode', title: $t('energyConsumption.energyConsumptionCollectionDetails.taskNumber'), minWidth: 200 },
    {
      field: 'type',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.collectionMode'),
      minWidth: 200,
      slots: {
        default: 'type',
      },
    },
    { field: 'workstationName', title: $t('energyConsumption.energyConsumptionCollectionDetails.workstationName'), minWidth: 250 },
    { field: 'energyEquipCode', title: $t('energyConsumption.energyConsumptionCollectionDetails.collectTheInstrumentNumber'), minWidth: 200 },
    {
      field: 'energyEquipName',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.collectTheInstrumentName'),
      minWidth: 200,
    },
    {
      field: 'startTime',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.collectionStartTime'),
      minWidth: 200,
    },
    {
      field: 'startValue',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.startReadingCollection'),
      minWidth: 200,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'endTime',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.collectionEndTime'),
      minWidth: 200,
    },
    {
      field: 'endValue',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.readingAtTheEndOfCollection'),
      minWidth: 200,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'energyValue',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.collectTheTotalEnergyConsumption'),
      minWidth: 200,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'catchUser',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.catchUser'),
      minWidth: 200,
    },
    {
      field: 'errorName',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.exceptionType'),
      minWidth: 200,
    },
    {
      field: 'remark',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.remark'),
      minWidth: 200,
    },
    {
      field: 'action',
      title: $t('energyConsumption.energyConsumptionCollectionDetails.action'),
      minWidth: 100,
      fixed: 'right',
      slots: {
        default: 'action',
      },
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
 * 获取物料类型的中文描述
 * @param state 物料类型编码编码
 */
function getTypeText(state: number) {
  switch (state * 1) {
    case 1: {
      return $t('energyConsumption.energyConsumptionCollectionDetails.naturalGas');
    }
    case 2: {
      return $t('energyConsumption.energyConsumptionCollectionDetails.electricity');
    }
    case 3: {
      return $t('energyConsumption.energyConsumptionCollectionDetails.waterCoalSlurry');
    }
    case 4: {
      return $t('energyConsumption.energyConsumptionCollectionDetails.cokeOvenGas');
    }
    default: {
      return $t('energyConsumption.energyConsumptionStatistics.undefinedType');
    }
  }
}

// endregion

// region 查询数据
// 查询参数
const queryParams = ref({
  // 查询时间
  searchTime: [] as any,
  // 工单号
  worksheetCode: '',
  // 产品名称
  collectionType: '',
  // 异常类型
  errorName: '',
  // 工作站名称
  workstationName: '',
});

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
    viewNonProductionEnergyConsumptionDetails({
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
  });
}

// endregion

// region 文件下载

function downloadTemplate() {
  const params: any = { ...queryParams.value };
  if (params.searchTime && params.searchTime.length === 2) {
    params.startTime = params.searchTime[0].format('YYYY-MM-DD');
    params.endTime = params.searchTime[1].format('YYYY-MM-DD');
    params.searchTime = undefined;
  }
  getExcelPathFSCEnergyConsumption(params).then((data) => {
    window.open(data);
  });
}

// endregion

// region 编辑

// 是否显示抽屉
const show = ref(false);
// 当前编辑行
const editItem = ref<any>();
// 表单ref
const editForm = ref<any>();
// form表单规则验证
const editRules = ref<any>({
  energyEquipCode: [
    { message: $t('page.common.requiredField'), required: true, trigger: 'change' },
  ],
  type: [{ message: $t('page.common.requiredField'), required: true, trigger: 'change' }],
  collectionTime: [
    { message: $t('page.common.requiredField'), required: true, trigger: 'change' },
  ],
  startValue: [{ message: $t('page.common.requiredField'), required: true, trigger: 'change' }],
  endValue: [{ message: $t('page.common.requiredField'), required: true, trigger: 'change' }],
  energyValue: [{ message: $t('page.common.requiredField'), required: true, trigger: 'change' }],
});

/**
 * 显示编辑抽屉
 * @param row
 */
function showDrawer(row: any) {
  editItem.value = { ...row };
  editItem.value.collectionTime =
    editItem.value.startTime || editItem.value.endTime
      ? [dayjs(editItem.value.startTime), dayjs(editItem.value.endTime)]
      : [];
  show.value = true;
}

/**
 * 关闭抽屉
 */
function close() {
  show.value = false;
  editItem.value = {};
}

// 提交状态
const submitLoading = ref(false);

/**
 * 提交
 */
function submit() {
  submitLoading.value = true;
  editForm.value.validate().then(() => {
    const params: any = {
      ...editItem.value,
    };
    if (params.collectionTime && params.collectionTime.length === 2) {
      params.startTime = params.collectionTime[0].format('YYYY-MM-DD');
      params.endTime = params.collectionTime[1].format('YYYY-MM-DD');
      params.collectionTime = undefined;
    }
    updateFSCEnergyConsumption(params)
      .then(() => {
        message.success($t('common.successfulOperation'));
        close();
        gridApi.reload();
      })
      .finally(() => {
        submitLoading.value = false;
      });
  });
}

// endregion

// region 工作站列表
const listOfWorkstations = ref<any>([]);

/**
 * 查询工作站列表
 */
function queryTheWorkstationList() {
  getFSCEnergyConsumption().then((list) => {
    listOfWorkstations.value = [];
    list.forEach((item: string) => {
      listOfWorkstations.value.push({
        label: item,
        value: item,
      });
    });
  });
}

// endregion

// region 生产异常类型列表
const listOfProductionExceptionTypes = ref<any>([]);

/**
 * 查询生产异常类型列表
 */
function queryTheListOfProductionExceptionTypes() {
  getFSCErrorName().then((list) => {
    listOfProductionExceptionTypes.value = [];
    list.forEach((item: string) => {
      listOfProductionExceptionTypes.value.push({
        label: item,
        value: item,
      });
    });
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
  queryTheWorkstationList();
  queryTheListOfProductionExceptionTypes();
});

// endregion
</script>

<template>
  <Page>
    <!-- region 搜索 -->
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <!-- 时间范围 -->
        <FormItem
          :label="$t('productionDaily.timeFrame')"
          style="margin-bottom: 1em"
        >
          <RangePicker v-model:value="queryParams.searchTime" />
        </FormItem>

        <!-- 设备编号 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.equipmentNumber',
            )
          "
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.worksheetCode" />
        </FormItem>

        <!-- 异常类型 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.exceptionType',
            )
          "
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.errorName"
            :options="listOfProductionExceptionTypes"
            show-search
            allow-clear
            class="!w-48"
          />
        </FormItem>

        <!-- 工作站名称 -->
        <FormItem
          :label="$t('productionDaily.workstationName')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.workstationName"
            :options="listOfWorkstations"
            show-search
            allow-clear
            class="!w-48"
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
        <template #toolbar-tools>
          <!-- 导出按钮 -->
          <Button type="primary" @click="downloadTemplate()">
            {{ $t('common.export') }}
          </Button>
        </template>
        <template #type="{ row }">
          <span> {{ getTypeText(row.type) }} </span>
        </template>
        <template #action="{ row }">
          <!-- 编辑按钮 ="{ row }" -->
          <Tooltip v-if="author.includes('编辑')">
            <template #title>
              {{ $t('common.edit') }}
            </template>
            <Button
              :icon="h(MdiEditOutline, { class: 'inline-block size-6' })"
              type="link"
              @click="showDrawer(row)"
            />
            <!--        @click="editRow(row, true)"-->
          </Tooltip>
        </template>
      </Grid>
    </Card>
    <!-- endregion -->
    <Drawer
      :title="$t('common.edit')"
      v-model:open="show"
      placement="right"
      :width="500"
      :footer-style="{ textAlign: 'right' }"
      @close="close"
    >
      <Form
        ref="editForm"
        :label-col="{ span: 8 }"
        :model="editItem"
        :rules="editRules"
        :wrapper-col="{ span: 16 }"
        autocomplete="off"
      >
        <!-- 采集仪表编号 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.collectTheInstrumentNumber',
            )
          "
          name="energyEquipCode"
        >
          <Input v-model:value="editItem.energyEquipCode" />
        </FormItem>
        <!-- 采集模式 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.collectionMode',
            )
          "
          name="type"
        >
          <RadioGroup v-model:value="editItem.type">
            <Radio value="1">
              {{
                $t(
                  'energyConsumption.energyConsumptionCollectionDetails.naturalGas',
                )
              }}
            </Radio>
            <Radio value="2">
              {{
                $t(
                  'energyConsumption.energyConsumptionCollectionDetails.electricity',
                )
              }}
            </Radio>
            <Radio value="3">
              {{
                $t(
                  'energyConsumption.energyConsumptionCollectionDetails.waterCoalSlurry',
                )
              }}
            </Radio>
            <Radio value="4">
              {{
                $t(
                  'energyConsumption.energyConsumptionCollectionDetails.cokeOvenGas',
                )
              }}
            </Radio>
          </RadioGroup>
        </FormItem>
        <!-- 采集时间 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.collectionTime',
            )
          "
          name="collectionTime"
        >
          <RangePicker v-model:value="editItem.collectionTime" show-time />
        </FormItem>
        <!-- 采集开始读数 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.startReadingCollection',
            )
          "
          name="startValue"
        >
          <InputNumber v-model:value="editItem.startValue" :min="0" />
        </FormItem>
        <!-- 采集结束读数 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.readingAtTheEndOfCollection',
            )
          "
          name="endValue"
        >
          <InputNumber
            v-model:value="editItem.endValue"
            :min="editItem.startValue || 0"
          />
        </FormItem>
        <!-- 采集总能耗 -->
        <FormItem
          :label="
            $t(
              'energyConsumption.energyConsumptionCollectionDetails.collectTheTotalEnergyConsumption',
            )
          "
          name="energyValue"
        >
          <InputNumber v-model:value="editItem.energyValue" />
        </FormItem>
      </Form>
      <!-- 定义抽屉的底部按钮 -->
      <template #footer>
        <!-- 取消按钮，点击后关闭作业站分配抽屉 -->
        <Button danger type="primary" @click="close" class="mr-4">
          {{ $t('common.cancel') }}
        </Button>
        <!-- 确认分配按钮，点击后调用 submit 方法提交设备资源分配信息 -->
        <Button type="primary" @click="submit" :loading="submitLoading">
          {{ $t('common.confirm') }}
        </Button>
      </template>
    </Drawer>
  </Page>
</template>

<style scoped></style>
