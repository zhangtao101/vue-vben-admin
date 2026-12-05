<script lang="ts" setup>
import type { TreeProps } from 'ant-design-vue';

import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';

import { computed, h, onMounted, ref } from 'vue';
import { useRoute } from 'vue-router';

import { Page } from '@vben/common-ui';
import { MdiSearch } from '@vben/icons';
import { useAccessStore } from '@vben/stores';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Card,
  Checkbox,
  Col,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  Row,
  Select,
  Space,
  TabPane,
  Tabs,
  Tooltip,
  Tree,
  Upload,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addPASFile,
  downloadMaterialsTemplate,
  materialUpDownSafe,
  queryMaterialInfoById,
  queryMaterialInfoDetail,
  queryMaterialInfoList,
  queryMaterialInfoProductReferences,
  queryMaterialTree,
  queryPasFile,
  updateNameToLabelAndIQC,
  updatePASFile,
} from '#/api';
import { $t } from '#/locales';
import { queryAuth } from '#/util';
import MSDDrawer from '#/util/component/MSDDrawer.vue';
import { formatThousands } from '#/util/formatter-util';

// region 表格操作

/**
 * 物料类型格式化：-1 称重，0 扫码，1 倒扣料，4 其他
 * @param {object} params - 单元格参数
 * @param {number|string} params.cellValue - 单元格值
 * @returns {string} 物料类型文案
 */
function formatUndercutFlag({ cellValue }: any) {
  if (Number(cellValue) === -1) {
    return $t('basic.bomManagement.materialsInform.weighing');
  }
  if (Number(cellValue) === 0) {
    return $t('basic.bomManagement.materialsInform.scanCode');
  }
  if (Number(cellValue) === 1) {
    return $t('basic.bomManagement.materialsInform.reverseDeduction');
  }
  if (Number(cellValue) === 4) {
    return $t('basic.bomManagement.materialsInform.other');
  }
  return '';
}

/**
 * 入库方式格式化：V 自动仓，N 非自动仓
 * @param {object} params - 单元格参数
 * @param {string} params.cellValue - 单元格值
 * @returns {string} 入库方式文案
 */
function formatWmsInputType({ cellValue }: any) {
  if (cellValue === 'V') {
    return $t('basic.bomManagement.materialsInform.autoWarehouse');
  }
  if (cellValue === 'N') {
    return $t('basic.bomManagement.materialsInform.nonAutoWarehouse');
  }
  return '';
}

/** 物料分类 zprgb 的取码与文案映射 */
const ZPRGB_TEXT_MAP: Record<string, string> = {
  A: 'zprgbMixedWater',
  B: 'zprgbMixing',
  C: 'zprgbFinished',
  E: 'zprgbSauce',
  F: 'zprgbGravityFreeSemi',
  Z: 'zprgbAuxiliary',
};

/**
 * 物料分类格式化：A 配合水，B 制面（搅拌），C 包装（完成品），E 汤酱包，Z 原辅材料，F 无重力搅拌半成品
 * @param {object} params - 单元格参数
 * @param {string} params.cellValue - 单元格值
 * @returns {string} 物料分类文案
 */
function formatZprgb({ cellValue }: any) {
  const key = ZPRGB_TEXT_MAP[cellValue];
  return key ? $t(`basic.bomManagement.materialsInform.${key}`) : '';
}

const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    {
      field: 'isQualityTest',
      title: $t('baseInfo.inspection'),
      minWidth: 80,
      slots: { default: 'selectedState' },
    },
    {
      field: 'isContract',
      title: $t('baseInfo.contract'),
      minWidth: 80,
      slots: { default: 'selectedState' },
    },
    {
      field: 'isHalf',
      title: $t('baseInfo.semiFinished'),
      minWidth: 80,
      slots: { default: 'selectedState' },
    },
    {
      field: 'isZeroStock',
      title: $t('baseInfo.zeroInventory'),
      minWidth: 80,
      slots: { default: 'selectedState' },
    },
    {
      field: 'materialTypeCode',
      title: $t('baseInfo.materialCategory'),
      minWidth: 80,
    },
    {
      field: 'zprgb',
      title: $t('basic.bomManagement.materialsInform.zprgb'),
      minWidth: 100,
      formatter: formatZprgb,
    },
    {
      field: 'materialCode',
      title: $t('baseInfo.materialCode'),
      minWidth: 150,
    },
    {
      field: 'materialDrawingCode',
      title: $t('baseInfo.packagingSpec'),
      minWidth: 150,
    },
    {
      field: 'materialName',
      title: $t('baseInfo.materialNameZh'),
      minWidth: 200,
    },
    {
      field: 'materialNameKo',
      title: $t('baseInfo.materialNameKo'),
      minWidth: 200,
    },
    {
      field: 'materialNameEn',
      title: $t('baseInfo.materialNameEn'),
      minWidth: 200,
    },
    { field: 'unit', title: $t('baseInfo.unit'), minWidth: 100 },
    {
      field: 'minPackNumber',
      title: $t('baseInfo.minPackageQuantity'),
      minWidth: 90,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'safeLevel',
      title: $t('baseInfo.safetyQuantity'),
      minWidth: 80,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'undercutFlag',
      title: $t('basic.bomManagement.materialsInform.undercutFlag'),
      minWidth: 100,
      formatter: formatUndercutFlag,
    },
    {
      field: 'wmsInputType',
      title: $t('basic.bomManagement.materialsInform.wmsInputType'),
      minWidth: 100,
      formatter: formatWmsInputType,
    },
    {
      field: 'action',
      fixed: 'right',
      slots: { default: 'action' },
      title: $t('baseInfo.action'),
      width: 220,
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

// endregion

// region 查询数据
// 查询参数
const queryParams = ref({
  // 材料编号
  materialCode: '',
  // 材料名称
  materialName: '',
  // 材料类别
  materialTypeCode: '',
});

/**
 * 查询数据
 * 这个函数用于向服务器发送请求，获取用户列表数据，并更新前端的数据显示和分页信息。
 */
function queryData({ page, pageSize }: any) {
  return new Promise((resolve, reject) => {
    /**
     * 调用 queryMaterialInfoList 函数，传入查询参数和分页信息。
     * 查询参数包括 queryParams.value 中的所有属性，以及当前页码和每页大小。
     */
    queryMaterialInfoList({
      ...queryParams.value, // 展开 queryParams.value 对象，包含所有查询参数。
      pageNum: page, // 当前页码。
      pageSize, // 每页显示的数据条数。
    })
      .then((response: any) => {
        // 处理返回数据
        const data = response.data || response;
        resolve({
          total: data.total || 0,
          items: data.results || [],
        });
      })
      .catch((error) => {
        reject(error);
      });
  });
}

// endregion

// region 树形菜单操作
// 当前选中的节点
const selectedKeys = ref<string[]>([]);
// 节点数据
const treeData = ref<TreeProps['treeData']>([
  { key: '', typeCode: '', typeName: $t('page.common.all'), childs: [] },
]);

// 树字段配置
const treeFieldNames = {
  children: 'childs',
  key: 'typeCode',
  title: 'typeName',
};

/**
 * 加载树数据
 */
function loadTreeData() {
  queryMaterialTree().then((response) => {
    const data = (response as any).data || response;
    if (Array.isArray(data) && data.length > 0 && treeData.value?.[0]) {
      treeData.value[0].childs = data;
    }
  });
}

/**
 * 树节点选择事件
 */
function handleSelect(keys: (number | string)[], _info: any) {
  if (keys.length > 0) {
    queryParams.value.materialTypeCode = keys[0]?.toString() || '';
    gridApi.reload();
  }
}

// endregion

// region 新增 / 编辑

// 抽屉是否显示
const showEditDrawer = ref(false);
// 编辑对象数据
const editMessage = ref({} as any);
/** 物料分类可选项取值：A 配合水，B 制面（搅拌），C 包装（完成品），E 汤酱包，F 无重力搅拌半成品，Z 原辅材料 */
const ZPRGB_OPTION_VALUES = ['A', 'B', 'C', 'E', 'F', 'Z'];

/** 物料分类单选选项（按 A/B/C/E/F/Z 顺序生成） */
const zprgbOptions = computed(() =>
  ZPRGB_OPTION_VALUES.map((value) => ({
    label: $t(`basic.bomManagement.materialsInform.${ZPRGB_TEXT_MAP[value]}`),
    value,
  })),
);

/** 物料类型下拉选项：-1 称重，0 扫码，1 倒扣料，4 其他 */
const undercutFlagOptions = computed(() => [
  {
    label: $t('basic.bomManagement.materialsInform.weighing'),
    value: -1,
  },
  {
    label: $t('basic.bomManagement.materialsInform.scanCode'),
    value: 0,
  },
  {
    label: $t('basic.bomManagement.materialsInform.reverseDeduction'),
    value: 1,
  },
  {
    label: $t('basic.bomManagement.materialsInform.other'),
    value: 4,
  },
]);

// 编辑对象表单验证规则
const editRules = ref({
  downSafe: [
    {
      message: $t('page.common.requiredField'),
      required: false,
      trigger: 'change',
    },
  ],
  materialCode: [
    {
      message: $t('page.common.requiredField'),
      required: false,
      trigger: 'change',
    },
  ],
  materialName: [
    {
      message: $t('page.common.requiredField'),
      required: false,
      trigger: 'change',
    },
  ],
  upSafe: [
    {
      message: $t('page.common.requiredField'),
      required: false,
      trigger: 'change',
    },
  ],
} as any);

/**
 * 显示编辑抽屉
 * @param row
 */
function showEdit(row: any) {
  showEditDrawer.value = true;
  queryMaterialInfoById({
    id: row.id,
  }).then((res: any) => {
    const data = res.data || res;
    editMessage.value = {
      ...data,
    };
  });
}

// 关闭模态框
function onClose() {
  showEditDrawer.value = false;
}
// 表单对象
const editFormRef = ref();

/**
 * 提交表单
 */
function submitForm() {
  editFormRef.value?.validate().then(() => {
    materialUpDownSafe(editMessage.value).then(() => {
      message.success($t('baseInfo.modifySuccess'));
      onClose();
      gridApi.reload();
    });
  });
}

// endregion

// region 更新物料标签描述

function updateDes(row: any) {
  updateNameToLabelAndIQC(row.materialCode).then(() => {
    message.success($t('common.successfulOperation'));
    gridApi.reload();
  });
}

// endregion

// region 维护pas

// 抽屉是否显示
const showPasDrawer = ref(false);
// 编辑对象数据
const editPasMessage = ref({} as any);
// 文件上传列表
const uploadFile = ref<any>([]);
const pasFormRef = ref();
/** 是否覆盖已存在的PAS文件：文件已存在时经用户确认后置为 true 重新提交 */
const coverPasFile = ref(false);

/**
 * 显示编辑抽屉
 * @param row
 */
function showPas(row: any) {
  const params = {
    materialCode: row.materialCode,
  };
  coverPasFile.value = false;
  queryPasFile(params).then((response) => {
    if (!response) {
      editPasMessage.value = {
        materialCode: row.materialCode,
        materialName: row.materialName,
        pas_describe: '',
      };
      uploadFile.value = [];
      showPasDrawer.value = true;
      return;
    }
    const data = (response as any).data || response;
    if (!data || data === null) {
      editPasMessage.value = {
        materialCode: row.materialCode,
        materialName: row.materialName,
        pas_describe: '',
      };
    } else {
      editPasMessage.value = Object.assign({}, data);
      editPasMessage.value.materialCode = row.materialCode;
      editPasMessage.value.materialName = row.materialName;
    }
    uploadFile.value = [];
    if (editPasMessage.value.filenames) {
      for (const item of editPasMessage.value.filenames) {
        uploadFile.value = [
          ...uploadFile.value,
          {
            name: item,
            path: '',
          },
        ];
      }
    }
    showPasDrawer.value = true;
  });
}

/**
 * 关闭模态框
 */
function pasClose() {
  showPasDrawer.value = false;
  editPasMessage.value = {} as any;
  uploadFile.value = [];
  pasFormRef.value?.clearValidate();
}

/**
 * 阻止文件选择后自动上传：文件仅随表单一起提交
 * @returns {boolean} 固定返回 false，阻止 Upload 自动上传
 * @throws 不主动抛出异常
 * @since 2026-10-12 00:00:00
 */
function beforePasUpload() {
  return false;
}

/**
 * 组装PAS文件提交参数（料号、文件描述、是否覆盖、文件列表，编辑时含主键）
 * @returns {FormData} PAS文件提交表单数据
 * @throws 不主动抛出异常
 * @since 2026-10-12 00:00:00
 */
function buildPasFormData() {
  const formData = new FormData();
  formData.append('material_code', editPasMessage.value.materialCode ?? '');
  formData.append('pas_describe', editPasMessage.value.pas_describe ?? '');
  formData.append('cover', String(coverPasFile.value));
  for (const item of uploadFile.value) {
    const file = item?.originFileObj ?? item?.raw;
    if (file) {
      formData.append('files', file, file.name);
    }
  }
  if (editPasMessage.value.id) {
    formData.append('id', editPasMessage.value.id);
  }
  return formData;
}

/**
 * 提交PAS文件：存在主键走更新接口，否则走新增接口
 * 文件已存在时接口返回业务提示，弹窗确认后以覆盖方式重新提交
 * @returns {Promise<void>} 提交完成后表单已关闭并刷新列表
 * @throws 不主动抛出异常，接口异常在内部处理
 * @since 2026-10-12 00:00:00
 */
function submitPasFile() {
  const formData = buildPasFormData();
  const submit = editPasMessage.value.id ? updatePASFile : addPASFile;
  return submit(formData)
    .then(() => {
      message.success($t('baseInfo.saveSuccess'));
      coverPasFile.value = false;
      pasClose();
      gridApi.reload();
    })
    .catch((error: any) => {
      // HTTP 异常已由全局拦截器统一提示，此处仅处理带业务提示的异常
      if (error?.response) {
        return;
      }
      if (!error?.message) {
        message.error($t('baseInfo.saveFailed'));
        return;
      }
      Modal.confirm({
        cancelText: $t('common.cancel'),
        content: error.message,
        okText: $t('common.confirm'),
        title: $t('common.prompt'),
        onCancel: () => {
          uploadFile.value = [];
        },
        onOk: () => {
          coverPasFile.value = true;
          return submitPasFile();
        },
      });
    });
}

/**
 * 提交PAS表单
 */
function submitPasForm() {
  pasFormRef.value?.validate().then(() => {
    submitPasFile();
  });
}

// endregion

// region 查看

// 抽屉是否显示
const showEyeDrawer = ref(false);
// 当前活跃的标签页
const activeKey = ref('1');

const eyeGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { title: $t('page.common.serialNumber'), type: 'seq', width: 50 },
    {
      field: 'productCode',
      title: $t('baseInfo.productCode'),
      minWidth: 120,
    },
    {
      field: 'productName',
      title: $t('baseInfo.productName'),
      minWidth: 120,
    },
    {
      field: 'useNumber',
      title: $t('baseInfo.usedMaterialQuantity'),
      minWidth: 120,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ],
  height: 500,
  stripe: true,
  sortConfig: {
    multiple: true,
  },
  // 分页配置，禁用分页
  pagerConfig: {
    enabled: false,
  },
  proxyConfig: {
    ajax: {
      query: async () => {
        return await queryEyeData();
      },
    },
  },
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
};

const [EyeGrid] = useVbenVxeGrid({ gridOptions: eyeGridOptions });

const eyeQueryParams = ref({
  materialCode: '',
});

function queryEyeData() {
  return new Promise((resolve, reject) => {
    /**
     * 调用 queryMaterialInfoProductReferences 函数查询产品引用
     */
    queryMaterialInfoProductReferences(eyeQueryParams.value.materialCode)
      .then((response: any) => {
        const data = response.data || response;
        resolve({
          total: data.length || 0,
          items: data || [],
        });
      })
      .catch((error) => {
        reject(error);
      });
  });
}

const remark = ref('');

/**
 * 查询物料描述
 */
function queryDes() {
  queryMaterialInfoDetail(eyeQueryParams.value.materialCode).then(
    (response: any) => {
      const data = response.data || response;
      remark.value = data || '';
    },
  );
}

/**
 * 显示抽屉
 * @param row
 */
function showEye(row: any) {
  showEyeDrawer.value = true;
  eyeQueryParams.value.materialCode = row.materialCode;
  queryDes();
}

/**
 * 关闭抽屉
 */
function eyeClose() {
  showEyeDrawer.value = false;
  activeKey.value = '1';
}

// endregion

// region 查看MSD

/** MSD 抽屉是否显示 */
const showMSDDrawer = ref(false);
/** 当前查看的材料编码 */
const msdMaterialCode = ref('');
/** 当前查看的材料名称 */
const msdMaterialName = ref('');

/**
 * 显示 MSD 抽屉
 * @param row
 */
function showMSD(row: any) {
  msdMaterialCode.value = row.materialCode;
  msdMaterialName.value = row.materialName;
  showMSDDrawer.value = true;
}

// endregion

// region 权限查询
// 当前页面按钮权限列表
const author = ref<string[]>([]);
// endregion

// region 初始化
// 路由信息
const route = useRoute();
// 权限store
const accessStore = useAccessStore();

onMounted(() => {
  // 查询权限
  queryAuth(route.meta.code as string).then((data) => {
    author.value = data;
  });
  // 加载树数据
  loadTreeData();
});

// endregion

// region 文件上传和{{ $t('common.downloadTemplate') }}

// 上传接口地址
const uploadAction = `/ht/${import.meta.env.VITE_GLOB_MES_MAIN}/base/materialInfo/saveByExcel`;

function handleUploadSuccess() {
  message.success($t('baseInfo.uploadSuccessMessage'));
  gridApi.reload();
}

function handleUploadError() {
  message.error($t('baseInfo.uploadFailMessage'));
}

function downloadTemplate() {
  downloadMaterialsTemplate().then((response: any) => {
    const data = response.data || response;
    if (data) {
      window.location.href = data;
    }
  });
}

// endregion
</script>

<template>
  <Page>
    <!-- region 搜索 -->
    <Card class="!mb-8">
      <Form :model="queryParams" layout="inline">
        <!-- 材料编号 -->
        <FormItem
          :label="$t('basic.bomManagement.materialCode')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.materialCode" />
        </FormItem>
        <!-- 材料名称 -->
        <FormItem
          :label="$t('basic.bomManagement.materialName')"
          style="margin-bottom: 1em"
        >
          <Input v-model:value="queryParams.materialName" />
        </FormItem>

        <FormItem style="margin-bottom: 1em">
          <Button
            :icon="h(MdiSearch, { class: 'inline-block mr-2' })"
            type="primary"
            @click="gridApi.reload()"
          >
            {{ $t('common.search') }}
          </Button>
        </FormItem>
      </Form>
    </Card>
    <!-- endregion -->

    <!-- region 主要内容显示区域 -->

    <Row :gutter="16">
      <!-- region 树形菜单 -->
      <Col :lg="6" :md="8" :sm="4" :xl="4" :xs="10">
        <Card class="min-h-96">
          <Tree
            v-model:selected-keys="selectedKeys"
            :field-names="treeFieldNames"
            :tree-data="treeData"
            @select="handleSelect"
          />
        </Card>
      </Col>
      <!-- endregion -->
      <!-- region 表格主体 -->
      <Col :lg="18" :md="16" :sm="20" :xl="20" :xs="14">
        <Card>
          <Grid>
            <template #toolbar-tools>
              <Upload
                v-if="author.includes('编辑')"
                :action="uploadAction"
                :headers="{ Authorization: `${accessStore.accessToken}` }"
                :multiple="true"
                :show-file-list="false"
                name="file"
                @success="handleUploadSuccess"
                @error="handleUploadError"
              >
                <Button type="primary">{{ $t('common.upload') }}</Button>
              </Upload>
              <Button
                v-if="author.includes('编辑')"
                type="primary"
                @click="downloadTemplate"
                class="ml-4"
              >
                {{ $t('page.common.downloadTemplate') }}
              </Button>
            </template>
            <template #action="{ row }">
              <!-- 编辑按钮 -->
              <Tooltip v-if="author.includes('编辑')">
                <template #title>{{ $t('common.edit') }}</template>
                <Button
                  :icon="
                    h(Icon, {
                      icon: 'mdi:edit-outline',
                      class: 'inline-block size-6',
                    })
                  "
                  class="mx-1"
                  type="link"
                  @click="showEdit(row)"
                />
              </Tooltip>

              <!-- 维护PAS按钮 -->
              <Tooltip v-if="author.includes('维护PAS')">
                <template #title>
                  {{ $t('common.maintenancePAS') }}
                </template>
                <Button
                  :icon="
                    h(Icon, {
                      icon: 'mdi-light:settings',
                      class: 'inline-block size-6',
                    })
                  "
                  class="mx-1"
                  type="link"
                  @click="showPas(row)"
                />
              </Tooltip>

              <!-- 更新物料标签描述按钮 -->
              <Tooltip v-if="author.includes('更新物料标签描述')">
                <template #title>
                  {{ $t('common.updatedMaterialLabelDescription') }}
                </template>
                <Button
                  :icon="
                    h(Icon, {
                      icon: 'mdi:update',
                      class: 'inline-block size-6',
                    })
                  "
                  class="mx-1"
                  type="link"
                  @click="updateDes(row)"
                />
              </Tooltip>

              <!-- 查看 -->
              <Tooltip v-if="author.includes('查看')">
                <template #title>{{ $t('common.view') }}</template>
                <Button
                  type="link"
                  :icon="
                    h(Icon, {
                      icon: 'mdi:eye',
                      class: 'inline-block text-2xl',
                    })
                  "
                  class="mx-1"
                  @click="showEye(row)"
                />
              </Tooltip>

              <!-- 查看MSD -->
              <Tooltip v-if="author.includes('MSD')">
                <template #title>
                  {{ $t('basic.bomManagement.msd.title') }}
                </template>
                <Button
                  type="link"
                  :icon="
                    h(Icon, {
                      icon: 'mdi:shield-half-full',
                      class: 'inline-block size-5',
                    })
                  "
                  class="mx-1"
                  @click="showMSD(row)"
                />
              </Tooltip>
            </template>
            <template #selectedState="{ row, column }">
              <Checkbox v-model:checked="row[column.field]" disabled />
            </template>
          </Grid>
        </Card>
      </Col>
      <!-- endregion -->
    </Row>

    <!-- endregion -->

    <!-- region 编辑 -->
    <Drawer
      v-model:open="showEditDrawer"
      :footer-style="{ textAlign: 'right' }"
      :title="$t('common.edit')"
      :width="600"
      class="custom-class"
      placement="right"
      root-class-name="root-class-name"
      style="color: red"
    >
      <Form
        :label-col="{ span: 8 }"
        :model="editMessage"
        :rules="editRules"
        :wrapper-col="{ span: 16 }"
        autocomplete="off"
        ref="editFormRef"
      >
        <!-- 材料编号 -->
        <FormItem
          :label="$t('basic.bomManagement.materialCode')"
          name="materialCode"
        >
          <Input v-model:value="editMessage.materialCode" disabled />
        </FormItem>
        <!-- 物料名称（中文） -->
        <FormItem :label="$t('baseInfo.materialNameZh')" name="materialName">
          <Input v-model:value="editMessage.materialName" disabled />
        </FormItem>
        <!-- 物料名称（韩文） -->
        <FormItem :label="$t('baseInfo.materialNameKo')" name="materialNameKo">
          <Input v-model:value="editMessage.materialNameKo" disabled />
        </FormItem>
        <!-- 物料名称（英文） -->
        <FormItem :label="$t('baseInfo.materialNameEn')" name="materialNameEn">
          <Input v-model:value="editMessage.materialNameEn" disabled />
        </FormItem>
        <!-- 包装规格 -->
        <FormItem
          :label="$t('baseInfo.packagingSpec')"
          name="materialDrawingCode"
        >
          <Input v-model:value="editMessage.materialDrawingCode" />
        </FormItem>
        <!-- 安全量上限 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.upSafe')"
          name="upSafe"
        >
          <InputNumber v-model:value="editMessage.upSafe" :min="0" />
        </FormItem>
        <!-- 安全量下限 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.downSafe')"
          name="downSafe"
        >
          <InputNumber v-model:value="editMessage.downSafe" :max="0" />
        </FormItem>
        <!-- 物料类型：-1 称重，0 扫码，1 倒扣料，4 其他 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.undercutFlag')"
          name="undercutFlag"
        >
          <Select
            v-model:value="editMessage.undercutFlag"
            class="w-full"
            :options="undercutFlagOptions"
            allow-clear
          />
        </FormItem>
        <!-- 入库方式：V 自动仓，N 非自动仓（暂不展示） -->

        <FormItem
          :label="$t('basic.bomManagement.materialsInform.wmsInputType')"
          name="wmsInputType"
        >
          <Radio.Group v-model:value="editMessage.wmsInputType" disabled>
            <Radio value="V">
              {{ $t('basic.bomManagement.materialsInform.autoWarehouse') }}
            </Radio>
            <Radio value="N">
              {{ $t('basic.bomManagement.materialsInform.nonAutoWarehouse') }}
            </Radio>
          </Radio.Group>
        </FormItem>

        <!-- 物料分类：A 配合水，B 制面（搅拌），C 包装（完成品），E 汤酱包，F 无重力搅拌半成品，Z 原辅材料 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.zprgb')"
          name="zprgb"
        >
          <Radio.Group v-model:value="editMessage.zprgb" disabled>
            <Radio
              v-for="item in zprgbOptions"
              :key="item.value"
              :value="item.value"
            >
              {{ item.label }}
            </Radio>
          </Radio.Group>
        </FormItem>
      </Form>

      <template #footer>
        <Space>
          <!-- 取消 -->
          <Button @click="onClose">
            {{ $t('common.cancel') }}
          </Button>
          <!-- 确认 -->
          <Button type="primary" @click="submitForm">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
    <!-- endregion -->

    <!-- region PAS维护 -->
    <Drawer
      v-model:open="showPasDrawer"
      :footer-style="{ textAlign: 'right' }"
      :title="$t('common.maintenancePAS')"
      :width="600"
      class="custom-class"
      placement="right"
      root-class-name="root-class-name"
    >
      <Form
        :label-col="{ span: 8 }"
        :model="editPasMessage"
        :wrapper-col="{ span: 16 }"
        autocomplete="off"
        name="editMessageForm"
        ref="pasFormRef"
      >
        <!-- 材料编号 -->
        <FormItem
          :label="$t('basic.bomManagement.materialCode')"
          name="materialCode"
        >
          <Input v-model:value="editPasMessage.materialCode" disabled />
        </FormItem>
        <!-- 材料名称 -->
        <FormItem
          :label="$t('basic.bomManagement.materialName')"
          name="materialName"
        >
          <Input v-model:value="editPasMessage.materialName" disabled />
        </FormItem>
        <!-- 文件描述 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.pasDescribe')"
          name="pas_describe"
        >
          <Input v-model:value="editPasMessage.pas_describe" />
        </FormItem>
        <!-- 文件 -->
        <FormItem
          :label="$t('basic.bomManagement.materialsInform.files')"
          name="files"
        >
          <Upload
            v-model:file-list="uploadFile"
            :before-upload="beforePasUpload"
            :max-count="10"
            multiple
          >
            <Button type="primary">{{ $t('common.selectFile') }}</Button>
          </Upload>
        </FormItem>
      </Form>

      <template #footer>
        <Space>
          <!-- 取消 -->
          <Button @click="pasClose">
            {{ $t('common.cancel') }}
          </Button>
          <!-- 确认 -->
          <Button type="primary" @click="submitPasForm">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
    <!-- endregion -->

    <!-- region 查看详情 -->
    <Drawer
      v-model:open="showEyeDrawer"
      :footer-style="{ textAlign: 'right' }"
      :height="600"
      :title="$t('common.view')"
      class="custom-class"
      placement="top"
      root-class-name="root-class-name"
    >
      <Tabs v-model:active-key="activeKey">
        <TabPane
          key="1"
          :tab="$t('basic.bomManagement.materialsInform.productReference')"
        >
          <EyeGrid v-if="activeKey === '1'" />
        </TabPane>
        <TabPane
          key="3"
          :tab="$t('basic.bomManagement.materialsInform.productDescription')"
        >
          {{ remark }}
        </TabPane>
      </Tabs>
      <template #footer>
        <Space>
          <!-- 关闭 -->
          <Button @click="eyeClose">
            {{ $t('common.close') }}
          </Button>
        </Space>
      </template>
    </Drawer>
    <!-- endregion -->

    <!-- region 查看MSD -->
    <MSDDrawer
      v-model:visible="showMSDDrawer"
      :material-code="msdMaterialCode"
      :material-name="msdMaterialName"
      :has-permission="author.includes('MSD')"
      @refresh="gridApi.reload()"
    />
    <!-- endregion -->
  </Page>
</template>

<style scoped></style>
