<script setup lang="ts">
/**
 * [INPUT]: 依赖 qs、requestClient、useVbenVxeGrid、listSysUser 与国际化资源
 * [OUTPUT]: 对外提供用户选择抽屉组件与 select 事件
 * [POS]: IPC 作业平台公共抽屉组件，供工序页面选择系统用户
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 13:58:25
 */
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { SysUserItem } from '#/api';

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
import { listSysUser } from '#/api';
import { $t } from '#/locales';

defineOptions({ name: 'UserSelectDrawer' });

// 选中用户后通知调用方
const emit = defineEmits<{
  select: [rows: SysUserItem[]];
}>();

// 抽屉可见性
const show = ref(false);

// 查询参数：与系统用户页面保持一致
const queryParams = ref({
  perName: '',
  userName: '',
});

/**
 * 格式化启用状态
 * @param params 单元格渲染参数
 * @param params.cellValue 表格单元格值
 * @returns 启用或停用文本
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function formatStatus({ cellValue }: any) {
  const enabled = cellValue === 1 || cellValue === '1' || cellValue === true;
  return enabled ? $t('common.enable') : $t('common.stopUsing');
}

/**
 * 格式化角色名称
 * @param params 单元格渲染参数
 * @param params.cellValue 表格单元格值，支持数组或字符串
 * @returns 以逗号分隔的角色名称
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function formatRoleNames({ cellValue }: any) {
  if (cellValue === null || cellValue === undefined || cellValue === '') {
    return '';
  }
  return Array.isArray(cellValue) ? cellValue.join(', ') : String(cellValue);
}

// 表格配置：单选用户列表，分页字段与系统用户页面一致
const gridOptions: VxeGridProps<SysUserItem> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'checkbox', width: 60 },
    { type: 'seq', width: 60, title: $t('userSelect.sequence') },
    {
      field: 'userName',
      title: $t('userSelect.userName'),
      minWidth: 150,
    },
    {
      field: 'perName',
      title: $t('userSelect.perName'),
      minWidth: 150,
    },
    {
      field: 'workNumber',
      title: $t('userSelect.workNumber'),
      minWidth: 150,
    },
    {
      field: 'isEnable',
      title: $t('userSelect.status'),
      minWidth: 100,
      formatter: formatStatus,
    },
    {
      field: 'roleNames',
      title: $t('userSelect.roleManagement'),
      minWidth: 150,
      formatter: formatRoleNames,
    },
    {
      field: 'discription',
      title: $t('userSelect.userDescription'),
      minWidth: 150,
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
      query: ({ page }) => {
        return queryData({
          pageNum: page.currentPage,
          pageSize: page.pageSize,
        });
      },
    },
  },
  stripe: true,
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

// 表格组件与实例
const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

/**
 * 查询用户列表数据
 * @param params 分页参数
 * @param params.pageNum 页码
 * @param params.pageSize 每页条数
 * @returns 用户列表分页结果
 * @throws 不主动抛出异常，接口失败时返回空列表
 * @since 2026-12-03 13:58:25
 */
function queryData({
  pageNum,
  pageSize,
}: {
  pageNum: number;
  pageSize: number;
}) {
  return new Promise<{ items: SysUserItem[]; total: number }>((resolve) => {
    const params = {
      ...queryParams.value,
      pageNum,
      pageSize,
    };
    listSysUser(params)
      .then((res: any) => {
        resolve({
          total: res?.total || 0,
          items: res?.list || [],
        });
      })
      .catch(() => {
        resolve({
          total: 0,
          items: [],
        });
      });
  });
}

/**
 * 打开用户选择抽屉并重置查询条件
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function open() {
  show.value = true;
  queryParams.value = {
    perName: '',
    userName: '',
  };
  const grid = (gridApi as any).grid;
  if (grid && grid.clearCheckboxRow) {
    grid.clearCheckboxRow();
  }
}

defineExpose({ open });

/**
 * 查询用户数据
 * @returns 无返回值
 * @throws 不主动抛出异常，接口错误由请求拦截器统一处理
 * @since 2026-12-03 13:58:25
 */
function handleQuery() {
  gridApi.reload();
}

/**
 * 重置查询条件并刷新表格
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function handleReset() {
  queryParams.value = {
    perName: '',
    userName: '',
  };
  gridApi.reload();
}

/**
 * 关闭抽屉并重置查询条件
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function handleClose() {
  show.value = false;
  queryParams.value = {
    perName: '',
    userName: '',
  };
}

/**
 * 确认选择：仅允许选择一位用户
 * @returns 无返回值，确认后触发 select 事件并关闭抽屉
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function handleConfirm() {
  const selectedRecords = (gridApi as any).grid?.getCheckboxRecords?.() ?? [];
  if (selectedRecords.length === 0) {
    message.warning($t('userSelect.pleaseSelect'));
    return;
  }
  if (selectedRecords.length > 1) {
    message.warning($t('userSelect.onlyOne'));
    return;
  }
  emit('select', selectedRecords as SysUserItem[]);
  handleClose();
}
</script>

<template>
  <Drawer
    v-model:open="show"
    :title="$t('userSelect.title')"
    width="900"
    :destroy-on-close="true"
    :footer-style="{ textAlign: 'right' }"
    @close="handleClose"
    class="z-3000!"
  >
    <!-- 查询区域 -->
    <Card :body-style="{ padding: '4px' }" class="!mb-4">
      <Row :gutter="16" align="middle">
        <Col :span="8">
          <FormItem :label="$t('userSelect.userName')" class="!mb-0">
            <Input
              v-model:value="queryParams.userName"
              :placeholder="$t('userSelect.userNamePlaceholder')"
              allow-clear
              @press-enter="handleQuery"
            />
          </FormItem>
        </Col>
        <Col :span="8">
          <FormItem :label="$t('userSelect.perName')" class="!mb-0">
            <Input
              v-model:value="queryParams.perName"
              :placeholder="$t('userSelect.perNamePlaceholder')"
              allow-clear
              @press-enter="handleQuery"
            />
          </FormItem>
        </Col>
        <Col :span="8">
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
        <template #toolbar-tools></template>
      </Grid>
    </div>

    <!-- 底部按钮 -->
    <template #footer>
      <Space class="w-full justify-end">
        <Button @click="handleClose">
          {{ $t('userSelect.cancel') }}
        </Button>
        <Button type="primary" @click="handleConfirm">
          <Icon icon="mdi:check" class="inline-block align-middle" />
          {{ $t('userSelect.confirm') }}
        </Button>
      </Space>
    </template>
  </Drawer>
</template>
