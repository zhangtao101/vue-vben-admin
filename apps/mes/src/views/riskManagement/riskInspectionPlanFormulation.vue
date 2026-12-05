<script lang="ts" setup>
import type { Dayjs } from 'dayjs';

import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { h, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiSearch } from '@vben/icons';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Cascader,
  DatePicker,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Popconfirm,
  RadioButton,
  RadioGroup,
  Select,
  Space,
  Textarea,
  Tooltip,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  getInspectionTypeNamelist,
  getItemListByType,
  listSysPerson,
  planDelete,
  planInsert,
  planList,
  planUpdate,
  planUpdateStatus,
  queryDictionaryByCode,
  queryHiddenDangerInspectionType,
  queryOrganizationTree,
  queryPlanDetail,
  sourceList,
} from '#/api';
import { $t } from '#/locales';
import { flattenTree, queryAuth } from '#/util';
import CalendarSelection from '#/util/component/calendarSelection.vue';
import { formatThousands } from '#/util/formatter-util';

// region 表格操作

const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    {
      field: 'planCode',
      title: $t('hiddenDangerInspectionPlan.planCode'),
      minWidth: 150,
    },
    {
      field: 'planName',
      title: $t('hiddenDangerInspectionPlan.planName'),
      minWidth: 150,
    },
    {
      field: 'manager',
      title: $t('riskManagement.planTaskResponsiblePerson'),
      minWidth: 150,
    },
    { field: 'riskName', title: $t('riskManagement.RiskName'), minWidth: 150 },
    { field: 'riskType', title: $t('riskManagement.riskType'), minWidth: 150 },
    {
      field: 'startTime',
      title: $t('riskManagement.planCheckStartTime'),
      minWidth: 180,
    },
    {
      field: 'endTime',
      title: $t('riskManagement.planCheckEndTime'),
      minWidth: 180,
    },
    {
      field: 'calendarName',
      title: $t('hiddenDangerInspectionPlan.calendarName'),
      minWidth: 150,
    },
    {
      field: 'cycle',
      title: $t('hiddenDangerInspectionPlan.inspectionPeriod'),
      minWidth: 150,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    /* { field: 'checkType', title: '检查类别', minWidth: 150 },
    { field: 'checkCriteria', title: '检查标准', minWidth: 150 },
    { field: 'areaCode', title: '巡检区域', minWidth: 150 },
    { field: 'area', title: '巡检项目', minWidth: 150 },*/
    {
      field: 'timeType',
      title: $t('riskManagement.planType'),
      minWidth: 150,
      slots: { default: 'timeType' },
    },
    {
      field: 'isUse',
      fixed: 'right',
      slots: { default: 'isUse' },
      title: $t('hiddenDangerInspectionPlan.planEnabled'),
      minWidth: 150,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('page.common.action'),
      minWidth: 150,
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

// 查询参数
const queryParams = ref<any>({});
/**
 * 查询数据
 * 这个函数用于向服务器发送请求，获取用户列表数据，并更新前端的数据显示和分页信息。
 */
function queryData({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    const params: any = { ...queryParams.value };
    planList({
      ...params, // 展开 queryParams.value 对象，包含所有查询参数。
      pageNum: page, // 当前页码。
      pageSize, // 每页显示的数据条数。
    })
      .then(({ total, list }) => {
        // 处理 queryWorkstation 函数返回的 Promise，获取总条数和数据列表。
        resolve({
          total,
          items: list || [{}],
        });
      })
      .catch((error) => {
        resolve({
          total: 0,
          items: [{}],
        });
        reject(error);
      });
  });
}

// endregion

// region 新增 / 编辑
/**
 * 计划类型
 */
const timeTypeOptions = [
  {
    label: $t('riskManagement.cyclePlan'),
    value: 1,
  },
  {
    label: $t('riskManagement.dailyInspection'),
    value: 0,
  },
];
// 是否显示编辑
const showEdit = ref(false);
/**
 * 新增/编辑表单引用
 */
const formRef = ref<any>();
/**
 * 编辑对象
 */
const editItem = ref<any>({});
/**
 * 是否编辑用户
 */
const isUserEdit = ref(false);
/**
 * 提交加载中
 */
const submitLoading = ref(false);
/**
 * 提交
 */
function submit() {
  formRef.value.validate().then(() => {
    const params = {
      ...editItem.value,
    };
    if (params.startTime) {
      params.startTime = params.startTime.format('YYYY-MM-DD HH:mm:ss');
    }
    if (params.endTime) {
      params.endTime = params.endTime.format('YYYY-MM-DD HH:mm:ss');
    }

    if (params.details) {
      params.idList = [];
      params.details.forEach((item: any) => {
        params.idList.push(item.id);
      });
      delete params.details;
    }
    const ob = params.id ? planUpdate(params) : planInsert(params);
    submitLoading.value = true;
    ob.then(() => {
      message.success($t('common.successfulOperation'));
      gridApi.reload();
      editClose();
    }).finally(() => {
      submitLoading.value = false;
    });
  });
}

/**
 * 显示编辑
 * @param row 编辑对象 为空值表示新增
 */
function showEditFun(row?: any) {
  showEdit.value = true;
  editItem.value = {};
  isUserEdit.value = !row;
  // 格式化
  const formatData = () => {
    if (editItem.value.startTime) {
      editItem.value.startTime = dayjs(editItem.value.startTime);
    }
    if (editItem.value.endTime) {
      editItem.value.endTime = dayjs(editItem.value.endTime);
    }
    if (editItem.value.manager) {
      editItem.value.userChenked = ['', editItem.value.manager];
    }
  };
  if (row) {
    queryPlanDetail(row.id).then((data) => {
      data.details = data.hazardCheckTypes;
      delete data.hazardCheckTypes;

      editItem.value = {
        ...data,
        riskName_riskType: `${row.riskName}&&${row.riskType}`,
      };

      editItem.value.details.forEach((item: any) => {
        queryInspectionType(item, true);
        inspectionTypeChange(item, true);
      });
      formatData();
    });
  }
}

/**
 * 关闭抽屉
 */
function editClose() {
  showEdit.value = false;
  editItem.value = {};
  isUserEdit.value = false;
}

// 禁用时间-开始时间
const disabledDate = (current: Dayjs) => {
  // Can not select days before today and today
  return current && current < dayjs().subtract(1, 'day');
};
// 禁用时间-结束时间
const disabledDateEnd = (current: Dayjs) => {
  // Can not select days before today and today
  return (
    current &&
    (current < dayjs().subtract(1, 'day') ||
      (editItem.value.startTime && current < editItem.value.startTime))
  );
};

/**
 * 添加计划详情
 */
function addDetail() {
  if (!editItem.value.details) {
    editItem.value.details = [];
  }
  editItem.value.details.push({});
}

/**
 * 添加所有计划详情
 */
function addAll() {
  getItemListByType(2).then((data) => {
    delete editItem.value.details;
    editItem.value.idList = [];
    data.forEach((item: any) => {
      editItem.value.idList.push(item);
    });
    setTimeout(() => {
      submit();
    }, 500);
  });
}

/**
 * 删除计划详情
 * @param index 计划详情索引
 */
function removeDetail(index: any) {
  editItem.value.details.splice(index, 1);
}

// endregion

// region 删除

/**
 * 删除
 * @param row
 */
function delItem(row: any) {
  planDelete(row.id).then(() => {
    message.success($t('common.successfulOperation'));
    gridApi.reload();
  });
}

// endregion

// region 巡检类型

const inspectionTypeOptions = ref<any[]>([]);

/**
 * 查询巡检类型
 * @param item 计划详情对象
 * @param isInit 是否初始化
 */
function queryInspectionType(item: any, isInit?: boolean) {
  if (!isInit) {
    item.checkItem = '';
  }
  getInspectionTypeNamelist({
    checkType: item.checkType,
    type: 2,
  }).then((data) => {
    inspectionTypeOptions.value = [];
    data.forEach((i: any) => {
      inspectionTypeOptions.value.push({
        label: i,
        value: i,
      });
    });
  });
}

/**
 * 巡检类型改变
 * @param item 计划详情对象
 * @param isInit 是否初始化
 */
function inspectionTypeChange(item: any, isInit?: boolean) {
  if (!isInit) {
    item.checkCriteria = '';
  }
  queryHiddenDangerInspectionType({
    checkType: item.checkType,
    checkItem: item.checkItem,
    type: 2, // 隐患1 ，风险2
  }).then(({ list }) => {
    item.checkCriteriaList = [];
    item.choose = '';
    list.forEach((i: any) => {
      item.checkCriteriaList.push({
        label: `${i.area}(${i.checkCriteria})`,
        value: i.area,
        checkCriteria: i.checkCriteria,
        id: i.id,
      });
    });
  });
}
/**
 * 地区/检查标准改变时， 记录选中的id
 * @param checkedItem
 * @param item
 */
function checkCriteriaChange(checkedItem: any, item: any) {
  item.checkCriteria = checkedItem.checkCriteria;
  item.area = checkedItem.value;
  item.id = checkedItem.id;
}

const filterOption = (input: string, option: any) => {
  return [option.label.toLowerCase(), option.value.toLowerCase()].includes(
    input.toLowerCase(),
  );
};

// endregion

// region 风险分类

// 检查类别选项
const checkTypeOptions = ref<any[]>([]);

/**
 * 根据父级字典编号查询数据
 */
function queryDataByParCode() {
  // 根据选中的菜单代码查询字典数据
  queryDictionaryByCode({
    pageNum: 1, // 当前页码
    pageSize: 9999, // 每页显示的条数
    parCode: 'RISKTYPE', // 父级编码
  }).then(({ list }: any) => {
    checkTypeOptions.value = [];
    list.forEach((item: any) => {
      checkTypeOptions.value.push({
        label: item.wordName,
        value: item.wordName,
      });
    });
  });
}

// endregion

// region 组织查询
// 组织数据
const treeData = ref<any>([]);
/**
 * 查询全部的组织树
 * 这个函数用于从服务器获取所有组织数据，并更新前端的树形数据结构。
 */
function queryAllOrganizations() {
  // 调用queryDictionaryTree API函数，获取菜单列表
  queryOrganizationTree().then((data) => {
    // 检查返回的数据是否存在且长度大于0
    if (data) {
      const arr = flattenTree(
        {
          children: [data],
        },
        'children',
      );
      treeData.value = [];
      arr.forEach((item: any) => {
        treeData.value.push({
          label: item.orgFullName,
          value: item.orgCode,
          isLeaf: false,
        });
      });
    }
  });
}

// endregion

// region 用户查询

function userSearch(selectedOptions: any) {
  const targetOption = selectedOptions[selectedOptions.length - 1];
  targetOption.loading = true;

  listSysPerson({
    orgCode: targetOption.value,
    pageNum: 1, // 当前页码。
    pageSize: 25, // 每页显示的数据条数。
  })
    .then(({ list }) => {
      list.forEach((item: any) => {
        item.label = item.perName;
        item.value = item.perName;
      });
      targetOption.children = list;
    })
    .finally(() => {
      targetOption.loading = false;
    });
}

function userChange(_val: any, item: any) {
  if (item.length === 2) {
    const user = item[1];
    editItem.value.manager = user.perName;
    editItem.value.managerId = user.id;
  }
}

// endregion

// region 日历操作
// 是否打开日历抽屉
const calendarOpen = ref(false);
// 日历引用
const calendarSelectionRef = ref<any>();

/**
 * 打开日历抽屉
 */
function showCalendar() {
  calendarOpen.value = true;
}

/**
 * 关闭日历抽屉
 */
function closeCalendar() {
  calendarOpen.value = false;
}

/**
 * 设置日历相关信息
 */
function setCalendar() {
  const calendar = calendarSelectionRef.value.getValue();
  editItem.value.calendarName = calendar.calendarName;
  editItem.value.calendarId = calendar.id;
  closeCalendar();
}
// endregion

// region 风险评估标准
// 风险评估标准
const listOfEvaluationCriteria = ref<any>([]);

/**
 * 查询风险评估标准
 */
function queryEvaluationCriteria() {
  sourceList({
    pageNum: 1, // 当前页码。
    pageSize: 99_999, // 每页显示的数据条数。
  }).then(({ list }) => {
    listOfEvaluationCriteria.value = [];
    list.forEach((item: any) => {
      listOfEvaluationCriteria.value.push({
        label: item.riskName,
        value: `${item.riskName}&&${item.riskType}`,
      });
    });
  });
}

/**
 * 风险评估标准变更
 * @param val
 */
function evaluationCriteriaChange(val: any) {
  const arr = val.split('&&');
  editItem.value.riskName = arr[0];
  editItem.value.riskType = arr[1];
}
// endregion

// region 更新状态

function updateStatus(row: any) {
  planUpdateStatus(row.id).then(() => {
    message.success($t('common.successfulOperation'));
    gridApi.reload();
  });
}

// endregion

// region 权限查询

// 路由信息
const route = useRoute();
// 当前页面按钮权限列表
const author = ref<string[]>([]);

// endregion

// region 初始化

onMounted(() => {
  // 查询权限
  queryAuth(route.meta.code as string).then((data) => {
    author.value = data;
  });
  queryAllOrganizations();
  queryEvaluationCriteria();
  queryDataByParCode();
});

// endregion
</script>

<template>
  <Page>
    <!-- region 搜索 -->
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <!-- 检查类别 -->
        <!--        <FormItem
          :label="$t('hiddenDangerInspectionPlan.inspectionCategory')"
          style="margin-bottom: 1em"
        >
          <Select
            v-model:value="queryParams.checkType"
            :options="inspectionTypeOptions"
            show-search
            allow-clear
            class="!w-56"
            :filter-option="filterOption"
          />
        </FormItem>-->
        <!-- 巡检项目 -->
        <!--        <FormItem
          :label="$t('hiddenDangerInspectionPlan.inspectionItem')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.area" />
        </FormItem>-->

        <!-- 计划编号 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.planCode')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.planCode" />
        </FormItem>
        <!-- 计划名称 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.planName')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.planName" />
        </FormItem>
        <!-- 负责人 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.responsiblePerson')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.manager" />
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
          <Button
            type="primary"
            @click="showEditFun()"
            v-if="author.includes('新增')"
          >
            {{ $t('common.create') }}
          </Button>
        </template>

        <template #timeType="{ row }">
          <span v-if="row.timeType === 1">
            {{ $t('riskManagement.cycle') }}
          </span>
          <span v-else-if="row.timeType === 0">
            {{ $t('riskManagement.daily') }}
          </span>
        </template>
        <template #isUse="{ row }">
          <RadioGroup
            v-model:value="row.isUse"
            @change="updateStatus(row)"
            :disabled="!author.includes('状态变更')"
          >
            <RadioButton :value="1">
              {{ $t('status.enable') }}
            </RadioButton>
            <RadioButton :value="2">
              {{ $t('status.forbidden') }}
            </RadioButton>
          </RadioGroup>
        </template>
        <template #action="{ row }">
          <!-- 编辑按钮 ="{ row }" -->
          <Tooltip v-if="author.includes('编辑')">
            <template #title>
              {{ $t('common.edit') }}
            </template>
            <Button type="link" @click="showEditFun(row)">
              <Icon
                icon="mdi:square-edit-outline"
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
              :title="$t('ui.widgets.deletionConfirmation')"
              @confirm="delItem(row)"
            >
              <Button danger type="link">
                <Icon
                  icon="mdi-light:delete"
                  class="inline-block align-middle text-2xl"
                />
              </Button>
            </Popconfirm>
          </Tooltip>
        </template>
      </Grid>
    </Card>
    <!-- endregion -->

    <Drawer
      v-model:open="showEdit"
      :footer-style="{ textAlign: 'right' }"
      width="500"
      placement="right"
      :title="$t('common.edit')"
      @close="editClose"
    >
      <Form
        ref="formRef"
        :model="editItem"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 18 }"
      >
        <!-- 计划名称 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.planCode')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="editItem.planCode" disabled />
        </FormItem>
        <!-- 计划编号 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.planName')"
          style="margin-bottom: 1em"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="planName"
        >
          <Input v-model:value="editItem.planName" />
        </FormItem>
        <!-- 负责人 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.responsiblePerson')"
          :rules="[
            { required: false, message: $t('page.common.requiredField') },
          ]"
          name="userChenked"
        >
          <Cascader
            v-model:value="editItem.userChenked"
            :options="treeData"
            :load-data="userSearch"
            @change="userChange"
            change-on-select
            v-if="isUserEdit"
          />
          <template v-else>
            {{ editItem.manager }}
            <!-- 编辑按钮 ="{ row }" -->
            <Tooltip>
              <template #title>
                {{ $t('common.edit') }}
              </template>
              <Button type="link" @click="isUserEdit = true">
                <Icon
                  icon="mdi:square-edit-outline"
                  class="inline-block align-middle text-2xl"
                />
              </Button>
            </Tooltip>
          </template>
        </FormItem>
        <!-- 巡检类型 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.inspectionType')"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="timeType"
        >
          <RadioGroup
            v-model:value="editItem.timeType"
            :options="timeTypeOptions"
          />
        </FormItem>

        <!-- 开始时间 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.startTime')"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="startTime"
          v-if="[0, 1, 2].includes(editItem.timeType)"
        >
          <DatePicker
            v-model:value="editItem.startTime"
            :disabled-date="disabledDate"
            show-time
            format="YYYY-MM-DD HH:mm:ss"
          />
        </FormItem>

        <!-- 结束时间 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.endTime')"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="endTime"
          v-if="[1].includes(editItem.timeType)"
        >
          <DatePicker
            v-model:value="editItem.endTime"
            :disabled-date="disabledDateEnd"
            show-time
            format="YYYY-MM-DD HH:mm:ss"
          />
        </FormItem>

        <!-- 巡检周期 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.inspectionPeriod')"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="cycle"
          v-if="[1].includes(editItem.timeType)"
        >
          <InputNumber
            v-model:value="editItem.cycle"
            :min="0"
            :addon-after="$t('hiddenDangerInspectionPlan.day')"
          />
        </FormItem>

        <!-- 日历名称 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.calendarName')"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="calendarName"
          v-if="[0].includes(editItem.timeType)"
        >
          <Input v-model:value="editItem.calendarName" disabled>
            <template #addonAfter>
              <Button type="link" @click="showCalendar">
                {{ $t('ui.widgets.search.select') }}
              </Button>
            </template>
          </Input>
        </FormItem>

        <!--  风险名称 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.riskName')"
          style="margin-bottom: 1em"
          :rules="[
            { required: true, message: $t('page.common.requiredField') },
          ]"
          name="riskName_riskType"
        >
          <Select
            v-model:value="editItem.riskName_riskType"
            :options="listOfEvaluationCriteria"
            show-search
            class="!w-56"
            :filter-option="filterOption"
            @change="evaluationCriteriaChange"
          />
        </FormItem>
        <!-- 风险种类 -->
        <FormItem
          :label="$t('hiddenDangerInspectionPlan.riskType')"
          style="margin-bottom: 1em"
          v-if="false"
        >
          {{ editItem.riskType }}
        </FormItem>

        <template v-for="(item, index) of editItem.details" :key="index">
          <hr class="my-4" />
          <FormItem
            :label="$t('hiddenDangerInspectionStandard.riskClassification')"
            :rules="[
              { required: true, message: $t('page.common.requiredField') },
            ]"
            :name="['details', index, 'checkType']"
          >
            <Select
              v-model:value="item.checkType"
              :options="checkTypeOptions"
              @change="queryInspectionType(item)"
            />
          </FormItem>

          <!-- 检查类别 -->
          <FormItem
            :label="$t('hiddenDangerInspectionPlan.inspectionCategory')"
            style="margin-bottom: 1em"
            :rules="[
              { required: true, message: $t('page.common.requiredField') },
            ]"
            :name="['details', index, 'checkItem']"
          >
            <Select
              v-model:value="item.checkItem"
              :options="inspectionTypeOptions"
              show-search
              class="!w-56"
              :filter-option="filterOption"
              @change="inspectionTypeChange(item)"
            />
          </FormItem>

          <!-- 区域/标准选择 -->
          <FormItem :label="$t('hiddenDangerInspectionPlan.choose')">
            <Select
              v-model:value="item.choose"
              :options="item.checkCriteriaList"
              show-search
              class="!w-full"
              :filter-option="filterOption"
              @change="
                (_value, checkedItem) => checkCriteriaChange(checkedItem, item)
              "
            />
          </FormItem>

          <!-- 检查标准 -->
          <FormItem
            :label="$t('hiddenDangerInspectionPlan.inspectionStandard')"
            :rules="[
              { required: true, message: $t('page.common.requiredField') },
            ]"
            :name="['details', index, 'checkCriteria']"
          >
            <Textarea v-model:value="item.checkCriteria" readonly />
          </FormItem>

          <!-- 巡检区域 -->
          <FormItem
            :label="$t('hiddenDangerInspectionPlan.inspectionArea')"
            style="margin-bottom: 1em"
            :rules="[
              { required: true, message: $t('page.common.requiredField') },
            ]"
            :name="['details', index, 'area']"
          >
            <Input v-model:value="item.area" readonly />
          </FormItem>

          <FormItem :wrapper-col="{ span: 18, offset: 6 }">
            <Popconfirm
              :title="$t('page.common.confirmDeleteTitle')"
              @confirm="removeDetail(Number(index))"
              :ok-text="$t('common.confirm')"
              :cancel-text="$t('common.cancel')"
            >
              <Button type="primary" class="w-full" danger>
                {{ $t('common.delete') }}
              </Button>
            </Popconfirm>
          </FormItem>
          <hr class="my-4" />
        </template>

        <FormItem :wrapper-col="{ span: 18, offset: 6 }">
          <Button type="primary" class="w-full" @click="addDetail">
            {{ $t('common.add') }}
          </Button>
          <Button type="primary" class="my-2 w-full" @click="addAll">
            {{ $t('common.add') }}
            {{ $t('hiddenDangerInspectionTask.all') }}
          </Button>
        </FormItem>
      </Form>
      <!-- 抽屉底部操作按钮 -->
      <template #footer>
        <!-- 按钮组，包含取消和确认按钮 -->
        <Space>
          <!-- 取消按钮，点击后关闭人员操作抽屉 -->
          <Button @click="editClose">
            {{ $t('common.cancel') }}
          </Button>
          <!-- 确认按钮，点击后提交人员操作信息 -->
          <Button type="primary" @click="submit" :loading="submitLoading">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>

    <Drawer
      v-model:open="calendarOpen"
      :footer-style="{ textAlign: 'right' }"
      height="600"
      placement="top"
      :title="$t('common.edit')"
      @close="closeCalendar"
    >
      <CalendarSelection ref="calendarSelectionRef" v-if="calendarOpen" />

      <!-- 抽屉底部操作按钮 -->
      <template #footer>
        <!-- 按钮组，包含取消和确认按钮 -->
        <Space>
          <!-- 取消按钮，点击后关闭人员操作抽屉 -->
          <Button @click="closeCalendar">
            {{ $t('common.cancel') }}
          </Button>
          <!-- 确认按钮，点击后提交人员操作信息 -->
          <Button type="primary" @click="setCalendar">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
  </Page>
</template>

<style scoped></style>
