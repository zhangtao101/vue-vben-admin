<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { computed, h, onMounted, reactive, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiEditOutline, MdiEyeOutline, MdiSearch } from '@vben/icons';
import { useAccessStore } from '@vben/stores';

import {
  Button,
  Card,
  Checkbox,
  Col,
  DirectoryTree,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Space,
  Tabs,
  Tooltip,
  Upload,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  downloadProductBomTemplate,
  getBomDetailList,
  getBomDetailTree,
  queryProductBomTree,
  selectProductBom,
  updateBomDetail,
} from '#/api';
import { $t } from '#/locales';
import { queryAuth } from '#/util';
import { formatThousands } from '#/util/formatter-util';

// 路由信息
const route = useRoute();

// region 表格操作

// 表格配置
const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    { field: 'bomTypeName', title: $t('baseInfo.bomCategory'), minWidth: 80 },
    {
      field: 'productTypeName',
      title: $t('baseInfo.productCategory'),
      minWidth: 80,
    },
    { field: 'productCode', title: $t('baseInfo.productCode'), minWidth: 100 },
    { field: 'productName', title: $t('baseInfo.productName'), minWidth: 100 },
    { field: 'lineCode', title: $t('baseInfo.lineCode'), minWidth: 100 },
    { field: 'lineName', title: $t('baseInfo.lineName'), minWidth: 100 },
    {
      field: 'isLock',
      title: $t('baseInfo.locked'),
      minWidth: 100,
      slots: { default: 'selectedState' },
    },
    {
      field: 'isAudit',
      title: $t('baseInfo.audit'),
      slots: { default: 'selectedState' },
      minWidth: 100,
    },
    {
      field: 'isHalf',
      title: $t('baseInfo.semiFinished'),
      slots: { default: 'selectedState' },
      minWidth: 100,
    },
    {
      field: 'materialCode',
      title: $t('baseInfo.materialCode'),
      minWidth: 100,
    },
    { field: 'remark', title: $t('baseInfo.remarkDescription'), minWidth: 100 },
    {
      field: 'sourceProduct',
      title: $t('baseInfo.sourceProduct'),
      minWidth: 100,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('baseInfo.action'),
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
          page: page?.currentPage,
          pageSize: page?.pageSize,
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

// 当前选中的节点
const selectedKey = ref<any>(undefined);

/** 右侧是否展示选中树节点的 BOM 详情（设计BOM/多级展开），未选中时展示产品列表 */
const hasTreeSelected = computed(() => !!selectedKey.value);

// endregion

// region 数据查询

// 查询参数
const queryParams = ref({
  // 产品编号
  productCode: '',
  // 产线编号
  lineCode: '',
});

/**
 * 查询数据
 */
function queryData({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    const params: any = queryParams.value;
    // 调用 selectProductBom API函数，传递查询参数和分页信息
    selectProductBom({
      ...params, // 展开queryParams.value中的所有查询参数
      pageNum: page, // 当前页码。
      pageSize, // 每页显示的数据条数。
    })
      .then(({ total, results }) => {
        // 成功获取数据后，更新数据列表和总条数
        resolve({
          total,
          items: results,
        });
      })
      .catch((error) => {
        reject(error);
      });
  });
}

// endregion

// region 树形菜单操作

// 当前展开的节点
const expandedKeys = ref<string[]>([]);
// 当前选中的节点
const selectedKeys = ref<string[]>([]);
// 节点数据
const treeData = ref<any[]>([]);

/**
 * 查询产品BOM树
 * @since 2026-10-12
 */
function queryAllCategoryTree() {
  // 调用 queryProductBomTree API函数，按产品编号与产线编号获取产品BOM树
  queryProductBomTree({
    lineCode: queryParams.value.lineCode || undefined,
    productCode: queryParams.value.productCode || undefined,
  }).then((data) => {
    // 检查返回的数据是否存在且长度大于0
    if (data) {
      // 如果数据有效，更新treeData，添加"全部"节点
      treeData.value = [
        {
          value: '',
          label: $t('page.common.all'),
          children: data,
        },
      ];
    }
  });
}

/**
 * 处理树形控件选中事件（不修改查询参数）
 * 选中产品节点时，bomCode 取节点 value，右侧切换为设计BOM/多级展开展示；
 * 未选中（或选择「全部」）时，右侧展示产品BOM列表。
 * @param {any} _selectedKeys - 当前选中的节点键值
 * @param {object} info - 包含节点和选中状态的对象
 * @param {object} info.node - 当前操作的节点对象
 * @param {boolean} info.selected - 节点的选中状态
 * @since 2026-11-04
 */
function selectedTree(_selectedKeys: any, { node, selected }: any) {
  if (node.label === $t('page.common.all')) {
    // 全部节点：回到产品列表展示
    selectedKey.value = '';
    bomCode.value = '';
    clearBomDetail();
  } else if (selected) {
    // 选中产品节点：记录 BomCode，右侧展示该产品的BOM详情（默认设计BOM）
    selectedKey.value = node;
    bomCode.value = String(node.value ?? '');
    activeTabKey.value = 'first';
    clearBomDetail();
    if (bomCode.value) {
      loadDesignBom(bomCode.value);
    }
  } else {
    // 取消选中：回到产品列表展示
    selectedKey.value = undefined;
    bomCode.value = '';
    clearBomDetail();
  }
  gridApi.reload();
}

/**
 * 清空设计BOM与多级展开表格数据
 * @since 2026-11-04
 */
function clearBomDetail() {
  designGridData.splice(0, designGridData.length);
  expandGridData.splice(0, expandGridData.length);
}

/**
 * 查询按钮处理：同步刷新产品BOM树并重新加载列表
 */
function handleSearch() {
  queryAllCategoryTree();
  gridApi.reload();
}

// endregion

// region 权限查询
// 当前页面按钮权限列表
const author = ref<string[]>([]);

// endregion

// region 查看 BOM 详情

const detailModalVisible = ref(false);
const bomCode = ref('');
const activeTabKey = ref('first');

// 设计BOM表格数据
const designGridData = reactive<any[]>([]);
// 多级展开表格数据
const expandGridData = reactive<any[]>([]);

// 设计BOM表格配置
const designGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 60 },
    {
      field: 'isLowerestLevel',
      title: $t('baseInfo.lastLevel'),
      width: 80,
      slots: { default: 'isLowerestLevel' },
    },
    { field: 'orderNumber', title: $t('baseInfo.orderNumber'), width: 80 },
    // {
    //   field: 'materialTypeName',
    //   title: $t('baseInfo.materialCategory'),
    //   minWidth: 120,
    // },
    {
      field: 'materialCode',
      title: $t('baseInfo.materialCode'),
      minWidth: 120,
    },
    {
      field: 'materialName',
      title: $t('baseInfo.partOrMaterialName'),
      minWidth: 200,
    },
    // { field: 'codeNumber', title: $t('baseInfo.codeName'), width: 100 },
    // { field: 'perDosage', title: $t('baseInfo.perDosage'), width: 100 },
    {
      field: 'perQuantity',
      title: $t('baseInfo.perQuantity'),
      width: 100,
      align: 'right',
      headerAlign: 'center',
      // 单位数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : Number(cellValue).toFixed(3),
    },
    // { field: 'singleDosage', title: $t('baseInfo.singleDosage'), width: 100 },
    { field: 'unit', title: $t('baseInfo.unit'), width: 80 },
    // {
    //   field: 'conversionFaction',
    //   title: $t('baseInfo.conversionFaction'),
    //   width: 100,
    // },
    // {
    //   field: 'auxiliaryDoage',
    //   title: $t('baseInfo.auxiliaryDoage'),
    //   width: 100,
    // },
    // { field: 'auxiliaryUnit', title: $t('baseInfo.auxiliaryUnit'), width: 100 },
    { field: 'productCode', title: $t('baseInfo.productCode'), width: 120 },
    {
      field: 'lineCode',
      title: $t('baseInfo.productLineCode'),
      width: 120,
    },
    { field: 'lgort', title: $t('baseInfo.lgort'), width: 100 },
    // { field: 'supplier', title: $t('baseInfo.supplier'), width: 120 },
    // { field: 'useProcess', title: $t('baseInfo.useProcess'), width: 120 },
    { field: 'measureError', title: $t('baseInfo.measureError'), width: 100 },
    {
      field: 'baseQty',
      title: $t('baseInfo.baseQty'),
      width: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'batchQty',
      title: $t('baseInfo.batchQty'),
      width: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    // { field: 'remark', title: $t('baseInfo.remarkDescription'), minWidth: 150 },
  ],
  height: 500,
  data: designGridData,
  pagerConfig: {
    enabled: false,
  },
};

// 多级展开表格配置
const expandGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 60 },
    {
      field: 'isLowerestLevel',
      title: $t('baseInfo.lastLevel'),
      width: 80,
      slots: { default: 'isLowerestLevel' },
    },
    { field: 'orderNumber', title: $t('baseInfo.orderNumber'), width: 80 },
    // {
    //   field: 'materialTypeName',
    //   title: $t('baseInfo.materialCategory'),
    //   minWidth: 120,
    // },
    {
      field: 'materialCode',
      title: $t('baseInfo.materialCode'),
      minWidth: 120,
    },
    {
      field: 'materialName',
      title: $t('baseInfo.partOrMaterialName'),
      minWidth: 200,
    },
    // { field: 'codeNumber', title: $t('baseInfo.codeName'), width: 100 },
    // { field: 'perDosage', title: $t('baseInfo.perDosage'), width: 100 },
    {
      field: 'perQuantity',
      title: $t('baseInfo.perQuantity'),
      width: 100,
      align: 'right',
      headerAlign: 'center',
      // 单位数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : Number(cellValue).toFixed(3),
    },
    // { field: 'singleDosage', title: $t('baseInfo.singleDosage'), width: 100 },
    { field: 'unit', title: $t('baseInfo.unit'), width: 80 },
    // {
    //   field: 'conversionFaction',
    //   title: $t('baseInfo.conversionFaction'),
    //   width: 100,
    // },
    // {
    //   field: 'auxiliaryDoage',
    //   title: $t('baseInfo.auxiliaryDoage'),
    //   width: 100,
    // },
    // { field: 'auxiliaryUnit', title: $t('baseInfo.auxiliaryUnit'), width: 100 },
    { field: 'productCode', title: $t('baseInfo.productCode'), width: 120 },
    {
      field: 'lineCode',
      title: $t('baseInfo.productLineCode'),
      width: 120,
    },
    { field: 'lgort', title: $t('baseInfo.lgort'), width: 100 },
    // { field: 'supplier', title: $t('baseInfo.supplier'), width: 120 },
    // { field: 'useProcess', title: $t('baseInfo.useProcess'), width: 120 },
    { field: 'measureError', title: $t('baseInfo.measureError'), width: 100 },
    {
      field: 'baseQty',
      title: $t('baseInfo.baseQty'),
      width: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'batchQty',
      title: $t('baseInfo.batchQty'),
      width: 110,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    // { field: 'remark', title: $t('baseInfo.remarkDescription'), minWidth: 150 },
    {
      field: 'action',
      title: $t('baseInfo.action'),
      width: 100,
      fixed: 'right',
      slots: { default: 'action' },
    },
  ],
  height: 500,
  data: expandGridData,
  rowConfig: {
    isCurrent: true,
    isHover: true,
  },
  pagerConfig: {
    enabled: false,
  },
};

const [DesignGrid] = useVbenVxeGrid({ gridOptions: designGridOptions });
const [ExpandGrid] = useVbenVxeGrid({ gridOptions: expandGridOptions });

/**
 * 查看 BOM 详情
 */
function handleDetail(row: any) {
  activeTabKey.value = 'first';
  detailModalVisible.value = true;
  bomCode.value = row.bomCode;

  // 默认加载设计 BOM
  loadDesignBom(row.bomCode);
}

/**
 * 加载设计 BOM
 */
function loadDesignBom(code: string) {
  getBomDetailList(code).then((res: any) => {
    const data = res || [];
    designGridData.splice(0, designGridData.length, ...data);
  });
}

/**
 * 加载多级展开 BOM
 */
function loadExpandBom(code: string) {
  getBomDetailTree(code).then((res: any) => {
    const data = res || [];
    expandGridData.splice(0, expandGridData.length, ...data);
  });
}

/**
 * Tab 切换事件
 */
function handleTabChange(key: number | string) {
  if (key === 'second') {
    loadExpandBom(bomCode.value);
  }
}

// endregion

// region 修改 BOM 详情

// 修改抽屉是否显示
const editDrawerVisible = ref(false);
// 保存中状态（防止重复提交）
const editSaving = ref(false);
// 当前编辑的行（用于展示物料信息）
const editRow = ref<any>({});
// 修改表单数据
const editForm = reactive({
  id: 0,
  measureError: 0,
  baseQty: 0,
  batchQty: 0,
});

/**
 * 打开修改抽屉
 * @param row - 被修改的 BOM 明细行数据。
 * @since 2026-08-24 00:00:00
 */
function openEditModal(row: any) {
  editRow.value = row;
  editForm.id = row.id;
  editForm.measureError = row.measureError ?? 0;
  editForm.baseQty = row.baseQty ?? 0;
  editForm.batchQty = row.batchQty ?? 0;
  editDrawerVisible.value = true;
}

/**
 * 关闭修改抽屉，清空所有状态
 * @since 2026-08-24 00:00:00
 */
function handleEditClose() {
  editDrawerVisible.value = false;
  editRow.value = {};
  editForm.id = 0;
  editForm.measureError = 0;
  editForm.baseQty = 0;
  editForm.batchQty = 0;
}

/**
 * 保存修改（测量误差、基准数量、单批次数量）
 * @since 2026-08-24 00:00:00
 */
function handleEditSave() {
  editSaving.value = true;
  updateBomDetail({ ...editForm })
    .then(() => {
      message.success($t('basic.editSuccess'));
      handleEditClose();
      // 根据当前 Tab 刷新对应的详情表格
      if (activeTabKey.value === 'second') {
        loadExpandBom(bomCode.value);
      } else {
        loadDesignBom(bomCode.value);
      }
    })
    .finally(() => {
      editSaving.value = false;
    });
}

// endregion

// region 文件导入 / 模板下载

const accessStore = useAccessStore();
// 上传请求头信息
const uploadHeaders = ref<any>({
  Authorization: accessStore.accessToken,
});
// 上传地址
const uploadAction = ref<string>(
  `/ht/${import.meta.env.VITE_GLOB_MES_MAIN}/equipment/productbom/import`,
);
// 文件列表
const fileList = ref<any>([]);

/**
 * 处理文件上传状态变化
 * @param info - 包含文件上传信息的对象
 */
function handleUploadChange(info: any) {
  if (info.file.status === 'done') {
    // 上传成功，重新查询列表
    gridApi.reload();
    message.success($t('baseInfo.uploadSuccess'));
  } else if (info.file.status === 'error') {
    const errorMessage =
      info.file.response?.message || $t('baseInfo.uploadFailed');
    message.error(errorMessage);
  }
}

/**
 * 下载导入模板
 */
function downloadTemplate() {
  downloadProductBomTemplate().then((data: any) => {
    window.open(data);
  });
}

// endregion

// region 初始化

// 当组件挂载到DOM上后，立即执行的函数
onMounted(() => {
  // 调用queryAuth函数，用于获取用户权限信息
  queryAuth(route.meta.code as string).then((data) => {
    author.value = data;
  });
  // 调用 queryAllCategoryTree 函数，用于获取类别数据
  queryAllCategoryTree();
});
// todo 暂时做不下去了, 需要数据查看样式
// endregion
</script>

<template>
  <Page>
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <!-- 产品编号 -->
        <FormItem
          :label="$t('baseInfo.productCode')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.productCode" />
        </FormItem>
        <!-- 产线编号 -->
        <FormItem :label="$t('baseInfo.lineCode')" style="margin-bottom: 1em">
          <Input v-model:value="queryParams.lineCode" />
        </FormItem>

        <FormItem>
          <Button
            :icon="h(MdiSearch, { class: 'inline-block mr-2' })"
            type="primary"
            @click="handleSearch"
          >
            {{ $t('common.search') }}
          </Button>
        </FormItem>
      </Form>
    </Card>
    <!-- region 主要内容显示区域 -->
    <Row :gutter="16">
      <!-- region 树形菜单 -->
      <Col :lg="6" :md="8" :sm="8" :xl="8" :xs="8">
        <Card class="h-[60vh] overflow-y-auto">
          <DirectoryTree
            v-model:expanded-keys="expandedKeys"
            v-model:selected-keys="selectedKeys"
            :auto-expand-parent="false"
            :field-names="{
              children: 'children',
              title: 'label',
              key: 'value',
            }"
            :tree-data="treeData"
            @select="selectedTree"
          />
        </Card>
      </Col>
      <!-- endregion -->

      <!-- region 表格主体 -->
      <Col :lg="16" :md="16" :sm="16" :xl="16" :xs="16">
        <!-- 未选中树节点：展示产品BOM列表 -->
        <Card v-if="!hasTreeSelected" class="h-[60vh] overflow-y-auto">
          <Grid>
            <template #toolbar-tools>
              <!-- 产品导入 -->
              <Upload
                v-model:file-list="fileList"
                :action="uploadAction"
                :headers="uploadHeaders"
                :show-upload-list="false"
                name="file"
                @change="handleUploadChange"
              >
                <Button type="primary">
                  {{ $t('common.import') }}
                </Button>
              </Upload>
              <!-- 模板下载 -->
              <Button class="ml-4" type="primary" @click="downloadTemplate">
                {{ $t('common.templateDownload') }}
              </Button>
            </template>
            <template #selectedState="{ row, column }">
              <Checkbox v-model:checked="row[column.field]" disabled />
            </template>
            <template #action="{ row }">
              <Tooltip>
                <template #title>{{ $t('basic.bomManagement.view') }}</template>
                <Button
                  v-if="author.includes('查看')"
                  :icon="h(MdiEyeOutline, { class: 'inline-block size-6' })"
                  type="link"
                  @click="handleDetail(row)"
                />
              </Tooltip>
            </template>
          </Grid>
        </Card>
        <!-- 选中树节点：展示该产品的设计BOM / 多级展开详情 -->
        <Card v-else class="h-[60vh] overflow-y-auto">
          <Tabs v-model:active-key="activeTabKey" @change="handleTabChange">
            <Tabs.TabPane key="first" :tab="$t('baseInfo.designBOM')">
              <DesignGrid>
                <template #isLowerestLevel="{ row }">
                  <Checkbox :checked="row.isLowerestLevel" :disabled="true" />
                </template>
              </DesignGrid>
            </Tabs.TabPane>
            <Tabs.TabPane key="second" :tab="$t('baseInfo.multiLevelExpand')">
              <ExpandGrid>
                <template #isLowerestLevel="{ row }">
                  <Checkbox :checked="row.isLowerestLevel" :disabled="true" />
                </template>
                <template #action="{ row }">
                  <Tooltip>
                    <template #title>{{ $t('common.edit') }}</template>
                    <Button
                      v-if="author.includes('编辑')"
                      :icon="h(MdiEditOutline, { class: 'inline-block size-6' })"
                      type="link"
                      @click="openEditModal(row)"
                    />
                  </Tooltip>
                </template>
              </ExpandGrid>
            </Tabs.TabPane>
          </Tabs>
        </Card>
      </Col>
      <!-- endregion -->
    </Row>
    <!-- endregion -->

    <!-- 查看 BOM 详情 -->
    <Modal
      v-model:open="detailModalVisible"
      :title="
        activeTabKey === 'first'
          ? $t('baseInfo.designBOM')
          : $t('baseInfo.multiLevelExpand')
      "
      width="90%"
      :footer="null"
      :destroy-on-close="true"
    >
      <Tabs v-model:active-key="activeTabKey" @change="handleTabChange">
        <Tabs.TabPane key="first" :tab="$t('baseInfo.designBOM')">
          <DesignGrid>
            <template #isLowerestLevel="{ row }">
              <Checkbox :checked="row.isLowerestLevel" :disabled="true" />
            </template>
          </DesignGrid>
        </Tabs.TabPane>
        <Tabs.TabPane key="second" :tab="$t('baseInfo.multiLevelExpand')">
          <ExpandGrid>
            <template #isLowerestLevel="{ row }">
              <Checkbox :checked="row.isLowerestLevel" :disabled="true" />
            </template>
            <template #action="{ row }">
              <Tooltip>
                <template #title>{{ $t('common.edit') }}</template>
                <Button
                  v-if="author.includes('编辑')"
                  :icon="h(MdiEditOutline, { class: 'inline-block size-6' })"
                  type="link"
                  @click="openEditModal(row)"
                />
              </Tooltip>
            </template>
          </ExpandGrid>
        </Tabs.TabPane>
      </Tabs>
      <div style="margin-top: 16px; text-align: right">
        <Button @click="detailModalVisible = false">
          {{ $t('common.cancel') }}
        </Button>
      </div>
    </Modal>

    <!-- 修改 BOM 详情 -->
    <Drawer
      v-model:open="editDrawerVisible"
      :title="$t('common.edit')"
      width="480px"
      :destroy-on-close="true"
      @close="handleEditClose"
      :footer-style="{ textAlign: 'right' }"
    >
      <Form :label-col="{ span: 6 }" :wrapper-col="{ span: 18 }">
        <FormItem :label="$t('baseInfo.partOrMaterialName')">
          <Input :value="editRow.materialName" disabled />
        </FormItem>
        <FormItem :label="$t('baseInfo.materialCode')">
          <Input :value="editRow.materialCode" disabled />
        </FormItem>
        <FormItem :label="$t('baseInfo.measureError')">
          <InputNumber
            v-model:value="editForm.measureError"
            :min="0"
            :precision="0"
            style="width: 100%"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.baseQty')">
          <InputNumber
            v-model:value="editForm.baseQty"
            :min="0"
            :precision="0"
            style="width: 100%"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.batchQty')">
          <InputNumber
            v-model:value="editForm.batchQty"
            :min="0"
            :precision="0"
            style="width: 100%"
            disabled
          />
        </FormItem>
      </Form>

      <template #footer>
        <Space>
          <Button @click="handleEditClose">
            {{ $t('common.cancel') }}
          </Button>
          <Button type="primary" :loading="editSaving" @click="handleEditSave">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
  </Page>
</template>

<style scoped></style>
