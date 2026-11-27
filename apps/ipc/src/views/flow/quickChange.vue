<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { ref } from 'vue';

import { Page } from '@vben/common-ui';
import { $t } from '@vben/locales';

import { Button, message, Modal, Tag } from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { quickChangeCompare, quickChangeExecute } from '#/api';
import QuickChangePanel from '#/util/component/quickChangePanel.vue';

// region 面板引用
// 左侧面板（当前工单）
const leftPanelRef = ref();
// 右侧面板（换型工单）
const rightPanelRef = ref();
// endregion

// region 预检对比结果
// 预检对比弹窗
const showCompare = ref(false);
// 比对中
const comparing = ref(false);

// 比对结果行
const compareRows = ref<any[]>([]);

// 比对结果展示配置：文案 + 颜色
const resultMap: Record<number, { color: string; text: string }> = {
  1: {
    color: 'success',
    text: $t('quickChange.resultAuto'),
  },
  2: {
    color: 'warning',
    text: $t('quickChange.resultManual'),
  },
  3: {
    color: 'error',
    text: $t('quickChange.resultUnload'),
  },
};

const compareGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    {
      title: $t('quickChange.seq'),
      type: 'seq',
      width: 50,
    },
    {
      field: 'materialCode',
      title: $t('quickChange.materialCode'),
      minWidth: 110,
    },
    {
      field: 'materialName',
      title: $t('quickChange.materialName'),
      minWidth: 150,
    },
    {
      field: 'oldLocation',
      title: $t('quickChange.oldLocation'),
      minWidth: 90,
    },
    {
      field: 'newLocation',
      title: $t('quickChange.newLocation'),
      minWidth: 90,
    },
    {
      field: 'result',
      title: $t('quickChange.result'),
      minWidth: 100,
      slots: { default: 'result' },
    },
    {
      field: 'reason',
      title: $t('quickChange.reason'),
      minWidth: 220,
    },
  ],
  data: [],
  height: 400,
  pagerConfig: {
    enabled: false,
  },
  stripe: true,
  toolbarConfig: {
    custom: false,
    refresh: false,
    zoom: false,
  },
};

const [CompareGrid, compareGridApi] = useVbenVxeGrid({
  gridOptions: compareGridOptions,
  tableTitle: $t('quickChange.compareResult'),
});

/**
 * 预检对比
 * 左右面板各选中一条工单后，逐料号比对 BOM
 * @since 2026-11-27
 */
function handleCompare() {
  const left = leftPanelRef.value?.getSelection();
  const right = rightPanelRef.value?.getSelection();
  if (!left?.worksheetCode || !right?.worksheetCode) {
    message.warning($t('quickChange.selectOneWorksheetEach'));
    return;
  }
  comparing.value = true;
  quickChangeCompare({
    oldWorksheetCode: left.worksheetCode,
    nextWorksheetCode: right.worksheetCode,
    workstationCode: left.workstationCode,
  })
    .then((data: any) => {
      compareRows.value = data?.rows || data?.data?.rows || [];
      showCompare.value = true;
      setTimeout(() => {
        compareGridApi.grid.reloadData(compareRows.value);
      }, 500);
    })
    .finally(() => {
      comparing.value = false;
    });
}
// endregion

// region 执行
// 执行结果弹窗
const showResult = ref(false);
// 执行中
const executing = ref(false);

// 执行结果行
const resultRows = ref<any[]>([]);

const executeGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    {
      title: $t('quickChange.seq'),
      type: 'seq',
      width: 50,
    },
    {
      field: 'labelCode',
      title: $t('quickChange.labelCode'),
      minWidth: 170,
    },
    {
      field: 'materialCode',
      title: $t('quickChange.materialCode'),
      minWidth: 110,
    },
    {
      field: 'materialName',
      title: $t('quickChange.materialName'),
      minWidth: 150,
    },
    {
      field: 'action',
      title: $t('quickChange.action'),
      minWidth: 120,
    },
    {
      field: 'reason',
      title: $t('quickChange.reason'),
      minWidth: 220,
    },
  ],
  data: [],
  height: 400,
  pagerConfig: {
    enabled: false,
  },
  stripe: true,
  toolbarConfig: {
    custom: false,
    refresh: false,
    zoom: false,
  },
};

const [ExecuteGrid, executeGridApi] = useVbenVxeGrid({
  gridOptions: executeGridOptions,
  tableTitle: $t('quickChange.executeResult'),
});

/**
 * 执行快速换型
 * 左右面板各选中一条工单后确认执行，成功后展示逐标签执行结果
 * @since 2026-11-27
 */
function handleExecute() {
  const left = leftPanelRef.value?.getSelection();
  const right = rightPanelRef.value?.getSelection();
  if (!left?.worksheetCode || !right?.worksheetCode) {
    message.warning($t('quickChange.selectOneWorksheetEach'));
    return;
  }
  Modal.confirm({
    title: $t('common.prompt'),
    content: $t('quickChange.confirmExecute'),
    onOk: () => {
      executing.value = true;
      quickChangeExecute({
        oldWorksheetCode: left.worksheetCode,
        nextWorksheetCode: right.worksheetCode,
        workstationCode: left.workstationCode,
      })
        .then((data: any) => {
          message.success($t('quickChange.executeSuccess'));
          resultRows.value = data?.rows || [];
          // 结果为空时不弹窗展示
          if (resultRows.value.length === 0) {
            return;
          }
          showResult.value = true;
          setTimeout(() => {
            executeGridApi.grid.reloadData(resultRows.value);
          }, 500);
        })
        .finally(() => {
          executing.value = false;
        });
    },
  });
}
// endregion
</script>

<template>
  <Page>
    <!-- 左右两栏面板 -->
    <div class="flex gap-4">
      <div class="min-w-0 flex-1">
        <QuickChangePanel
          ref="leftPanelRef"
          :title="$t('quickChange.currentWorksheet')"
        />
      </div>
      <div class="min-w-0 flex-1">
        <QuickChangePanel
          ref="rightPanelRef"
          :title="$t('quickChange.nextWorksheet')"
        />
      </div>
    </div>

    <!-- 底部操作按钮：独立一行右对齐 -->
    <div class="!mt-4 flex justify-end">
      <Button :loading="comparing" class="!mr-3" @click="handleCompare">
        {{ $t('quickChange.compare') }}
      </Button>
      <Button :loading="executing" type="primary" @click="handleExecute">
        {{ $t('quickChange.execute') }}
      </Button>
    </div>

    <!-- 预检比对结果弹窗 -->
    <Modal
      v-model:open="showCompare"
      :footer="null"
      :title="$t('quickChange.compareResult')"
      :width="900"
    >
      <CompareGrid>
        <template #result="{ row }">
          <Tag :color="resultMap[row.result]?.color">
            {{ resultMap[row.result]?.text || row.result }}
          </Tag>
        </template>
      </CompareGrid>
    </Modal>

    <!-- 执行结果弹窗 -->
    <Modal
      v-model:open="showResult"
      :footer="null"
      :title="$t('quickChange.executeResult')"
      :width="900"
    >
      <ExecuteGrid />
    </Modal>
  </Page>
</template>
