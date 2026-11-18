<script setup lang="ts">
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { EquipSelectItem } from '#/api';

import { ref } from 'vue';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Col,
  Drawer,
  FormItem,
  Input,
  message,
  Row,
  Space,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import { getEquipSelectList } from '#/api';
import { $t } from '#/locales';

defineOptions({ name: 'EquipmentSelectDrawer' });

// Emits
const emit = defineEmits<{
  select: [rows: EquipSelectItem[]];
}>();

// ========== 抽屉控制 ==========
// 抽屉内部可见性状态：由 open 方法控制
const show = ref(false);

// ========== 已选状态 ==========
// 已选中的 equipmentCode 列表，用于数据加载完成后恢复选中状态
const selectedCodes = ref<string[]>([]);

// 是否单选：为 true 时确认阶段仅允许选择一台设备
const singleSelect = ref(false);

// ========== 查询参数 ==========
// 设备查询参数：包含设备编码、设备名称、设备分组编码
const queryParams = ref({
  equipmentCode: '',
  equipmentName: '',
  equipGroupCode: '',
});
// 设备类型
const equipmentTypeVal = ref<number | undefined>(0);
// 子产线代码：由调用方传入，作为设备查询的固定条件
const subLineCodeVal = ref<string>('');

// ========== 表格配置 ==========
/** 投料类型映射：3 单包 / 4 多包 / 5 料包 */
const FEED_TYPE_LABELS: Record<string, string> = {
  3: $t('equipmentSelect.packTypeSingle'),
  4: $t('equipmentSelect.packTypeMulti'),
  5: $t('equipmentSelect.packTypeBag'),
};

const gridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'checkbox', width: 60 },
    { type: 'seq', width: 60, title: $t('equipmentSelect.sequence') },
    {
      field: 'equipmentCode',
      title: $t('equipmentSelect.equipmentCode'),
      minWidth: 140,
    },
    {
      field: 'equipmentName',
      title: $t('equipmentSelect.equipmentName'),
      minWidth: 160,
    },
    // {
    //   field: 'equipGroupCode',
    //   title: $t('equipmentSelect.equipGroupCode'),
    //   minWidth: 120,
    // },
    // {
    //   field: 'equipGroupName',
    //   title: $t('equipmentSelect.equipGroupName'),
    //   minWidth: 120,
    // },
    // {
    //   field: 'location',
    //   title: $t('equipmentSelect.location'),
    //   minWidth: 140,
    // },
    {
      field: 'model',
      title: $t('equipmentSelect.feedType'),
      minWidth: 120,
      // 投料类型格式化：3 单包 / 4 多包 / 5 料包，其余原样展示
      formatter: ({ cellValue }: any) => {
        if (cellValue === null || cellValue === undefined || cellValue === '') {
          return '';
        }
        return FEED_TYPE_LABELS[String(cellValue)] ?? String(cellValue);
      },
    },
  ],
  checkboxConfig: {
    trigger: 'row',
  },
  height: 400,
  pagerConfig: {
    enabled: true,
    pageSize: 10,
  },
  proxyConfig: {
    ajax: {
      query: async ({ page }) => {
        return await queryData({
          pageNum: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  stripe: true,
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

// ========== 监听表格事件 ==========
/**
 * 表格数据加载完成后恢复已选中的行。
 * @since 2026-08-31
 */
function handleGridLoadEvent() {
  if (selectedCodes.value.length > 0) {
    const grid = (gridApi as any).grid;
    if (grid) {
      const tableData = grid.getData();
      tableData.forEach((row: EquipSelectItem) => {
        if (
          row.equipmentCode &&
          selectedCodes.value.includes(row.equipmentCode)
        ) {
          grid.setCheckboxRow(row, true);
        }
      });
    }
  }
}

const [Grid, gridApi] = useVbenVxeGrid({ gridEvents: {}, gridOptions });

// ========== 数据查询 ==========
/**
 * 查询设备列表数据。
 * @param params 包含 pageNum 和 pageSize 的分页参数
 * @returns 返回包含总数和数据列表的 Promise
 * @since 2026-08-31
 */
function queryData({
  pageNum,
  pageSize,
}: {
  pageNum: number;
  pageSize: number;
}) {
  return new Promise((resolve) => {
    const params = {
      ...queryParams.value,
      pageNum,
      pageSize,
      equipmentType:
        equipmentTypeVal.value && equipmentTypeVal.value > 0
          ? equipmentTypeVal.value
          : 1,
      subLineCode: subLineCodeVal.value || undefined,
    };

    getEquipSelectList(params)
      .then((res: any) => {
        resolve({
          total: res.total || 0,
          items: res.list || [],
        });
        // 数据加载完成后恢复选中状态
        setTimeout(() => {
          handleGridLoadEvent();
        }, 100);
      })
      .catch(() => {
        resolve({
          total: 0,
          items: [],
        });
      });
  });
}

// ========== open 方法 ==========
/**
 * 打开抽屉。
 * @param selectedRows 已选中的设备行数据，用于打开后恢复选中状态（可选）
 * @param single 是否单选，默认为 false（多选）
 * @param equipmentType 设备类型，默认为 0（全部）
 * @param subLineCode 子产线代码，作为设备查询的固定条件（可选，为空时不下传）
 * @since 2026-08-31
 */
function open(
  selectedRows?: EquipSelectItem[],
  single = false,
  equipmentType?: number,
  subLineCode?: string,
) {
  show.value = true;
  singleSelect.value = single;
  equipmentTypeVal.value = equipmentType;
  subLineCodeVal.value = subLineCode ?? '';
  // 清空表格选中状态
  const grid = (gridApi as any).grid;
  if (grid && grid.clearCheckboxRow) {
    grid.clearCheckboxRow();
  }
  // 保存已选的 equipmentCode 列表，用于恢复选中
  selectedCodes.value = (selectedRows || [])
    .map((row) => row.equipmentCode)
    .filter((code): code is string => !!code);
}

defineExpose({ open });

// ========== 查询 ==========
/**
 * 触发查询操作，刷新表格数据。
 * @since 2026-08-31
 */
function handleQuery() {
  gridApi.reload();
}

// ========== 重置 ==========
/**
 * 重置查询参数并刷新表格。
 * @since 2026-08-31
 */
function handleReset() {
  queryParams.value = {
    equipmentCode: '',
    equipmentName: '',
    equipGroupCode: '',
  };
  gridApi.reload();
}

// ========== 关闭抽屉 ==========
/**
 * 关闭抽屉并清空所有状态，回到初始状态。
 * @since 2026-08-31
 */
function handleClose() {
  show.value = false;
  // 关闭时清空所有可变状态，避免下次打开残留旧值
  singleSelect.value = false;
  selectedCodes.value = [];
  subLineCodeVal.value = '';
  queryParams.value = {
    equipmentCode: '',
    equipmentName: '',
    equipGroupCode: '',
  };
}

// ========== 确认选择 ==========
/**
 * 确认选择：单选模式下仅允许选择一台设备，校验通过后触发 emit 事件并关闭抽屉。
 * @since 2026-08-31
 */
function handleConfirm() {
  const selectedRecords = (gridApi as any).grid.getCheckboxRecords();
  if (singleSelect.value && selectedRecords.length > 1) {
    message.warning($t('equipmentSelect.onlyOne'));
    return;
  }
  emit('select', selectedRecords);
  handleClose();
}
</script>

<template>
  <Drawer
    v-model:open="show"
    :title="$t('equipmentSelect.title')"
    width="900"
    :destroy-on-close="true"
    :footer-style="{ textAlign: 'right' }"
    @close="handleClose"
    class="z-3000!"
  >
    <!-- 查询区域 -->
    <Card :body-style="{ padding: '4px' }" class="!mb-4">
      <Row :gutter="16" align="middle">
        <Col :span="6">
          <FormItem :label="$t('equipmentSelect.equipmentCode')" class="!mb-0">
            <Input
              v-model:value="queryParams.equipmentCode"
              :placeholder="$t('equipmentSelect.equipmentCodePlaceholder')"
              allow-clear
              @press-enter="handleQuery"
            />
          </FormItem>
        </Col>
        <Col :span="6">
          <FormItem :label="$t('equipmentSelect.equipmentName')" class="!mb-0">
            <Input
              v-model:value="queryParams.equipmentName"
              :placeholder="$t('equipmentSelect.equipmentNamePlaceholder')"
              allow-clear
              @press-enter="handleQuery"
            />
          </FormItem>
        </Col>
        <Col :span="6">
          <FormItem :label="$t('equipmentSelect.equipGroupCode')" class="!mb-0">
            <Input
              v-model:value="queryParams.equipGroupCode"
              :placeholder="$t('equipmentSelect.equipGroupCodePlaceholder')"
              allow-clear
              @press-enter="handleQuery"
            />
          </FormItem>
        </Col>
        <Col :span="3">
          <Space>
            <Button @click="handleReset">{{ $t('common.reset') }}</Button>
            <Button type="primary" @click="handleQuery">
              {{ $t('common.query') }}
            </Button>
          </Space>
        </Col>
      </Row>
    </Card>

    <!-- 表格区域 -->
    <div>
      <Grid>
        <!-- 必须保留：抽屉内使用 VxeTable 时所需插槽 -->
        <template #toolbar-tools></template>
      </Grid>
    </div>

    <!-- 底部按钮 -->
    <template #footer>
      <Space class="w-full justify-end">
        <Button @click="handleClose">
          {{ $t('equipmentSelect.cancel') }}
        </Button>
        <Button type="primary" @click="handleConfirm">
          <Icon icon="mdi:check" class="inline-block align-middle" />
          {{ $t('equipmentSelect.confirm') }}
        </Button>
      </Space>
    </template>
  </Drawer>
</template>
