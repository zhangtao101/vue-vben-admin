<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import {
  Button,
  Drawer,
  Form,
  FormItem,
  Input,
  message,
  Space,
  Tag,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { mergeCheckTask, mergeTasks, queryMergeCandidates } from '#/api';
import { $t } from '#/locales';

defineOptions({
  name: 'MergeTaskDrawer',
});

// Emits
const emit = defineEmits<{
  success: [];
}>();

// 抽屉是否显示
const show = ref(false);
// 合单校验中
const checking = ref(false);
// 合单提交中
const submitting = ref(false);

// 查询条件
const queryParams = ref({
  materialCode: '',
  formCode: '',
  planCode: '',
});

// 待合单列表（本地维护，数据由任务列表上移移入）
const pendingRows = ref<any[]>([]);
// 已从任务列表移走的行ID，避免重新查询后恢复显示
const movedIds = ref<number[]>([]);

/**
 * 两个表格共用的列配置（待合单列表与任务列表展示内容一致）
 * @returns 列配置数组
 * @since 2026-11-27 10:00:00
 */
function buildColumns(): any[] {
  return [
    { type: 'checkbox', width: 50 },
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    {
      field: 'taskCode',
      title: $t('storeManagement.lineSideWarehouseTask.taskCode'),
      minWidth: 170,
    },
    {
      field: 'taskType',
      title: $t('storeManagement.lineSideWarehouseTask.taskType'),
      minWidth: 80,
      slots: { default: 'taskType' },
    },
    {
      field: 'taskSubType',
      title: $t('storeManagement.lineSideWarehouseTask.taskSubType'),
      minWidth: 80,
      slots: { default: 'taskSubType' },
    },
    {
      field: 'fromCode',
      title: $t('storeManagement.lineSideWarehouseTask.formCode'),
      minWidth: 150,
    },
    {
      field: 'planCode',
      title: $t('storeManagement.lineSideWarehouseTask.planCode'),
      minWidth: 120,
    },
    {
      field: 'materialCode',
      title: $t('storeManagement.lineSideWarehouseTask.materialCode'),
      minWidth: 100,
    },
    {
      field: 'materialName',
      title: $t('storeManagement.lineSideWarehouseTask.materialName'),
      minWidth: 150,
    },
    {
      field: 'availableNumber',
      title: $t('storeManagement.lineSideWarehouseTask.availableNumber'),
      minWidth: 90,
    },
    {
      field: 'needNumber',
      title: $t('storeManagement.lineSideWarehouseTask.needNumber'),
      minWidth: 90,
    },
  ];
}

/**
 * 任务类型文案：1 上架，-1 下架
 * @param {any} value 任务类型值
 * @returns {string} 对应文案，未知值返回空字符串
 * @since 2026-11-27 10:00:00
 */
function formatTaskType(value: any) {
  return value === 1
    ? $t('storeManagement.lineSideWarehouseTask.taskTypeUp')
    : value === -1
      ? $t('storeManagement.lineSideWarehouseTask.taskTypeDown')
      : '';
}

/**
 * 任务子类型文案：0 常规，1 合单，2 截料，3 调拨回仓
 * @param {any} value 子任务类型值
 * @returns {string} 对应文案，未知值返回空字符串
 * @since 2026-11-27 10:00:00
 */
function formatSubType(value: any) {
  return value === 0
    ? $t('storeManagement.lineSideWarehouseTask.subTypeRegular')
    : value === 1
      ? $t('storeManagement.lineSideWarehouseTask.subTypeMerge')
      : value === 2
        ? $t('storeManagement.lineSideWarehouseTask.subTypeCutting')
        : value === 3
          ? $t('storeManagement.lineSideWarehouseTask.subTypeTransferReturn')
          : '';
}

/**
 * 任务类型标签颜色：上架 blue，下架 orange
 * @param {any} value 任务类型值
 * @returns {string} ant-design-vue Tag 颜色值
 * @since 2026-11-27 10:00:00
 */
function taskTypeColor(value: any) {
  return value === 1 ? 'blue' : 'orange';
}

// region 待合单列表

const pendingGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  checkboxConfig: { highlight: true, trigger: 'row' },
  columns: buildColumns(),
  data: [],
  height: 260,
  pagerConfig: {
    enabled: false,
  },
  rowConfig: { keyField: 'id' },
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: false,
    zoom: false,
  },
};

const [PendingGrid, pendingGridApi] = useVbenVxeGrid({
  gridOptions: pendingGridOptions,
});

/**
 * 撤回：将选中的待合单行移回下方任务列表
 * @since 2026-11-27 10:00:00
 */
function handleWithdraw() {
  const rows = pendingGridApi.grid.getCheckboxRecords() as any[];
  if (rows.length === 0) {
    message.warning($t('storeManagement.lineSideWarehouseTask.selectRowPrompt'));
    return;
  }
  const ids = rows.map((row: any) => row.id);
  pendingRows.value = pendingRows.value.filter(
    (row: any) => !ids.includes(row.id),
  );
  movedIds.value = movedIds.value.filter((id) => !ids.includes(id));
  pendingGridApi.grid.reloadData(pendingRows.value);
  candidateGridApi.query();
}

/**
 * 合单校验：调用预检接口，被剔除的任务自动撤回任务列表
 * @since 2026-11-27 10:00:00
 */
function handleMergeCheck() {
  // 直接取待合单列表全部行，无需勾选
  const rows = pendingRows.value;
  if (rows.length === 0) {
    message.warning($t('storeManagement.lineSideWarehouseTask.selectRowPrompt'));
    return;
  }
  checking.value = true;
  mergeCheckTask(rows.map((row: any) => row.id))
    .then((response: any) => {
      const data = response?.data || response;
      const removed: number[] = data?.removed || [];
      if (removed.length > 0) {
        message.warning(
          `${$t('storeManagement.lineSideWarehouseTask.mergeCheckRemoved')}${removed.join(', ')}`,
        );
        // 自动将被剔除的任务撤回任务列表
        pendingRows.value = pendingRows.value.filter(
          (row: any) => !removed.includes(row.id),
        );
        movedIds.value = movedIds.value.filter(
          (id) => !removed.includes(id),
        );
        pendingGridApi.grid.reloadData(pendingRows.value);
        candidateGridApi.query();
      } else {
        message.success(
          $t('storeManagement.lineSideWarehouseTask.mergeCheckPass'),
        );
      }
    })
    .finally(() => {
      checking.value = false;
    });
}

/**
 * 确认合单：调用合单执行接口，成功后刷新列表并关闭抽屉
 * @since 2026-11-27 10:00:00
 */
function handleConfirmMerge() {
  // 直接取待合单列表全部行，无需勾选
  const rows = pendingRows.value;
  if (rows.length === 0) {
    message.warning($t('storeManagement.lineSideWarehouseTask.selectRowPrompt'));
    return;
  }
  submitting.value = true;
  mergeTasks(rows.map((row: any) => row.id))
    .then(() => {
      message.success($t('storeManagement.lineSideWarehouseTask.mergeSuccess'));
      handleClose();
      emit('success');
    })
    .finally(() => {
      submitting.value = false;
    });
}

// endregion

// region 任务列表（合单候选）

const candidateGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  checkboxConfig: { highlight: true, trigger: 'row' },
  columns: buildColumns(),
  height: 300,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        return await queryCandidateData({
          page: page?.currentPage,
          pageSize: page?.pageSize,
        });
      },
    },
    page: false,
  },
  rowConfig: { keyField: 'id' },
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: false,
  },
};

const [CandidateGrid, candidateGridApi] = useVbenVxeGrid({
  gridOptions: candidateGridOptions,
});

/**
 * 查询合单候选任务，过滤掉已上移到待合单列表的行
 * @param {any} params 分页参数（page 当前页码，pageSize 每页条数）
 * @returns {Promise<{ items: any[]; total: number }>} 表格数据
 * @since 2026-11-27 10:00:00
 */
function queryCandidateData({ page, pageSize }: any) {
  return new Promise<{ items: any[]; total: number }>((resolve, reject) => {
    queryMergeCandidates({
      ...queryParams.value,
      pageNum: page || 1,
      pageSize: pageSize || 10,
    })
      .then((response: any) => {
        const data = response?.data || response;
        const items = (data.results || []).filter(
          (row: any) => !movedIds.value.includes(row.id),
        );
        resolve({
          items,
          total: data.total || 0,
        });
      })
      .catch((error) => {
        reject(error);
      });
  });
}

/**
 * 上移：将任务列表选中的行移入上方待合单列表
 * @since 2026-11-27 10:00:00
 */
function handleMoveUp() {
  const rows = candidateGridApi.grid.getCheckboxRecords() as any[];
  if (rows.length === 0) {
    message.warning($t('storeManagement.lineSideWarehouseTask.selectRowPrompt'));
    return;
  }
  const ids = rows.map((row: any) => row.id);
  movedIds.value.push(...ids);
  pendingRows.value.push(...rows);
  // 直接从候选表格移除，避免重新查询后数据回弹
  candidateGridApi.grid.remove(rows);
  pendingGridApi.grid.reloadData(pendingRows.value);
}

// endregion

/**
 * 打开合单抽屉，重置查询条件与本地列表
 * @since 2026-11-27 10:00:00
 */
function open() {
  show.value = true;
  queryParams.value = { materialCode: '', formCode: '', planCode: '' };
  pendingRows.value = [];
  movedIds.value = [];
  setTimeout(() => {
      candidateGridApi.grid.reloadData([]);
    candidateGridApi.reload();
  }, 200);
}

/**
 * 关闭抽屉并重置所有本地状态
 * @since 2026-11-27 10:00:00
 */
function handleClose() {
  show.value = false;
  checking.value = false;
  submitting.value = false;
  queryParams.value = { materialCode: '', formCode: '', planCode: '' };
  pendingRows.value = [];
  movedIds.value = [];
  pendingGridApi.grid.reloadData([]);
}

defineExpose({ open });
</script>

<template>
  <Drawer
    v-model:open="show"
    :footer-style="{ textAlign: 'right' }"
    :title="$t('storeManagement.lineSideWarehouseTask.mergeTask')"
    :width="1000"
    placement="right"
    @close="handleClose"
  >
    <!-- 查询区域 -->
    <Form :model="queryParams" layout="inline" class="!mb-3">
      <!-- 料号 -->
      <FormItem
        :label="$t('storeManagement.lineSideWarehouseTask.materialCode')"
        style="margin-bottom: 0.5em"
      >
        <Input v-model:value="queryParams.materialCode" />
      </FormItem>
      <!-- 来源单号 -->
      <FormItem
        :label="$t('storeManagement.lineSideWarehouseTask.formCode')"
        style="margin-bottom: 0.5em"
      >
        <Input v-model:value="queryParams.formCode" />
      </FormItem>
      <!-- 计划号 -->
      <FormItem
        :label="$t('storeManagement.lineSideWarehouseTask.planCode')"
        style="margin-bottom: 0.5em"
      >
        <Input v-model:value="queryParams.planCode" />
      </FormItem>
      <FormItem style="margin-bottom: 0.5em">
        <Button type="primary" @click="candidateGridApi.query()">
          {{ $t('common.search') }}
        </Button>
      </FormItem>
    </Form>

    <!-- 待合单列表 -->
    <div class="!mb-2">
      {{ $t('storeManagement.lineSideWarehouseTask.pendingMergeList') }}
    </div>
    <div>
      <PendingGrid>
        <template #toolbar-tools>
          <Space>
            <Button @click="handleWithdraw">
              {{ $t('storeManagement.lineSideWarehouseTask.withdraw') }}
            </Button>
            <Button :loading="checking" @click="handleMergeCheck">
              {{ $t('storeManagement.lineSideWarehouseTask.mergeCheckBtn') }}
            </Button>
            <Button :loading="submitting" type="primary" @click="handleConfirmMerge">
              {{ $t('storeManagement.lineSideWarehouseTask.confirmMerge') }}
            </Button>
          </Space>
        </template>
        <template #taskType="{ row }">
          <Tag :color="taskTypeColor(row.taskType)">
            {{ formatTaskType(row.taskType) }}
          </Tag>
        </template>
        <template #taskSubType="{ row }">
          <span>{{ formatSubType(row.taskSubType) }}</span>
        </template>
      </PendingGrid>
    </div>

    <!-- 任务列表 -->
    <div class="!mt-4 !mb-2">
      {{ $t('storeManagement.lineSideWarehouseTask.candidateTaskList') }}
    </div>
    <div>
      <CandidateGrid>
        <template #toolbar-tools>
          <Button type="primary" @click="handleMoveUp">
            {{ $t('storeManagement.lineSideWarehouseTask.moveUp') }}
          </Button>
        </template>
        <template #taskType="{ row }">
          <Tag :color="taskTypeColor(row.taskType)">
            {{ formatTaskType(row.taskType) }}
          </Tag>
        </template>
        <template #taskSubType="{ row }">
          <span>{{ formatSubType(row.taskSubType) }}</span>
        </template>
      </CandidateGrid>
    </div>

    <template #footer>
      <Button @click="handleClose">
        {{ $t('common.close') }}
      </Button>
    </template>
  </Drawer>
</template>
