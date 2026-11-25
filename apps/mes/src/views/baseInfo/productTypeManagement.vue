<script lang="ts" setup>
import type { VxeGridListeners, VxeGridProps } from '#/adapter/vxe-table';
import type { ProductClassProductItem } from '#/api/baseInfo/productTypeManagement.service';

import { h, ref } from 'vue';

import { Page } from '@vben/common-ui';
import {
  MdiEditOutline,
  MdiEyeOutline,
  MdiLightDelete,
  MdiSearch,
} from '@vben/icons';

import {
  Button,
  Card,
  Checkbox,
  CheckboxGroup,
  Drawer,
  Form,
  FormItem,
  Input,
  message,
  Modal,
  Space,
  Spin,
  Tooltip,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addProductClass,
  deleteProductClass,
  deleteProductClassProducts,
  getProductListByClassId,
  listUnboundMaterialInfos,
  saveProductClassProducts,
  searchProductClass,
  updateProductClass,
} from '#/api';
import { $t } from '#/locales';

defineOptions({ name: 'ProductTypeManagement' });

// region 主表格：产品类型列表
const gridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: [
    { type: 'seq', title: $t('baseInfo.serialNumber'), width: 60 },
    {
      field: 'productClassCode',
      title: $t('baseInfo.productClassCode'),
      minWidth: 150,
    },
    {
      field: 'productClassName',
      title: $t('baseInfo.productClassName'),
      minWidth: 150,
    },
    {
      field: 'remark',
      title: $t('baseInfo.productFeature'),
      minWidth: 180,
    },
    {
      field: 'action',
      fixed: 'right',
      title: $t('baseInfo.action'),
      width: 160,
      slots: { default: 'action' },
    },
  ],
  height: 500,
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
  proxyConfig: {
    ajax: {
      query: ({ page }) => {
        return searchProductClass({
          ...queryParams.value,
          pageNum: page?.currentPage,
          pageSize: page?.pageSize,
        }).then((response) => ({
          total: response.total || 0,
          items: response.list || [],
        }));
      },
    },
  },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });
// endregion

// region 查询条件
const queryParams = ref({
  productClassCode: undefined as string | undefined,
  productClassName: undefined as string | undefined,
});

/** 查询 */
function handleSearch() {
  gridApi.reload();
}

/** 重置 */
function handleReset() {
  queryParams.value = {
    productClassCode: undefined,
    productClassName: undefined,
  };
  gridApi.reload();
}
// endregion

// region 产品类型编辑抽屉
const showEditDrawer = ref(false);
const editMode = ref(false);
const formRef = ref();

const formData = ref({
  id: undefined as number | undefined,
  productClassCode: '',
  productClassName: '',
  remark: '',
});

const rules: any = {
  productClassCode: [
    {
      required: true,
      message: $t('baseInfo.inputProductClassCode'),
      trigger: 'blur',
    },
  ],
  productClassName: [
    {
      required: true,
      message: $t('baseInfo.inputProductClassName'),
      trigger: 'blur',
    },
  ],
  remark: [
    {
      required: true,
      message: $t('baseInfo.inputProductFeature'),
      trigger: 'blur',
    },
  ],
};

/** 新增产品类型 */
function handleAdd() {
  editMode.value = false;
  formData.value = {
    id: undefined,
    productClassCode: '',
    productClassName: '',
    remark: '',
  };
  showEditDrawer.value = true;
  formRef.value?.clearValidate();
}

/** 编辑产品类型 */
function handleEdit(row: any) {
  editMode.value = true;
  formData.value = {
    id: row.id,
    productClassCode: row.productClassCode,
    productClassName: row.productClassName,
    remark: row.remark,
  };
  showEditDrawer.value = true;
  formRef.value?.clearValidate();
}

/** 提交产品类型表单 */
function handleSubmit() {
  formRef.value?.validate().then(() => {
    const request = editMode.value
      ? updateProductClass({
          id: formData.value.id as number,
          productClassCode: formData.value.productClassCode,
          productClassName: formData.value.productClassName,
          remark: formData.value.remark,
        })
      : addProductClass({
          productClassCode: formData.value.productClassCode,
          productClassName: formData.value.productClassName,
          remark: formData.value.remark,
        });
    request.then(() => {
      message.success(
        editMode.value
          ? $t('baseInfo.updateSuccess')
          : $t('baseInfo.createSuccess'),
      );
      handleEditClose();
      gridApi.reload();
    });
  });
}

/** 关闭编辑抽屉 */
function handleEditClose() {
  showEditDrawer.value = false;
  formData.value = {
    id: undefined,
    productClassCode: '',
    productClassName: '',
    remark: '',
  };
  formRef.value?.resetFields();
}

/** 删除产品类型 */
function handleDelete(row: any) {
  Modal.confirm({
    title: $t('baseInfo.confirmTitle'),
    content: $t('baseInfo.confirmDelete'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    okType: 'danger',
    onOk() {
      deleteProductClass(row.id).then(() => {
        message.success($t('baseInfo.deleteSuccess'));
        gridApi.reload();
      });
    },
  });
}
// endregion

// region 关联产品抽屉（从上向下展开，展示产品类型关联的产品）
const showProductDrawer = ref(false);
/** 当前操作的产品类型行 */
const currentClassRow = ref<any>(null);

const productGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  rowConfig: { isHover: true, keyField: 'id' },
  checkboxConfig: {
    trigger: 'row',
  },
  columns: [
    { type: 'checkbox', width: 50 },
    { type: 'seq', title: $t('baseInfo.serialNumber'), width: 60 },
    {
      field: 'productCode',
      title: $t('baseInfo.productCode'),
      minWidth: 150,
    },
    {
      field: 'productName',
      title: $t('baseInfo.productName'),
      minWidth: 150,
    },
  ],
  height: 600,
  stripe: true,
  toolbarConfig: {
    custom: true,
    refresh: true,
    zoom: true,
  },
  proxyConfig: {
    ajax: {
      query: () => {
        if (!currentClassRow.value?.id) {
          return Promise.resolve({ items: [] });
        }
        return getProductListByClassId(currentClassRow.value.id).then(
          (list) => ({
            total: Array.isArray(list) ? list.length : 0,
            items: Array.isArray(list) ? list : [],
          }),
        );
      },
    },
  },
};

const productGridEvents: VxeGridListeners<any> = {
  /** 关联产品勾选变化：更新删除按钮可用状态 */
  checkboxChange: () => {
    productDeleteDisabled.value = getProductCheckedRows().length === 0;
  },
  checkboxAll: () => {
    productDeleteDisabled.value = getProductCheckedRows().length === 0;
  },
};

const [ProductGrid, productGridApi] = useVbenVxeGrid({
  gridEvents: productGridEvents,
  gridOptions: productGridOptions,
});

/** 查看关联产品 */
function handleViewProducts(row: any) {
  currentClassRow.value = row;
  showProductDrawer.value = true;
  productGridApi.reload();
}

/** 关联产品勾选记录 */
function getProductCheckedRows(): ProductClassProductItem[] {
  return (
    productGridApi.grid?.getCheckboxRecords?.() ?? []
  ) as ProductClassProductItem[];
}
// endregion

// region 关联产品删除
/** 删除按钮禁用状态：勾选后才可点击 */
const productDeleteDisabled = ref(true);

/** 删除勾选的关联产品 */
function handleDeleteProducts() {
  const rows = getProductCheckedRows();
  if (rows.length === 0) {
    message.warning($t('baseInfo.pleaseSelectProduct'));
    return;
  }
  Modal.confirm({
    title: $t('baseInfo.confirmTitle'),
    content: $t('baseInfo.confirmDelete'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    okType: 'danger',
    onOk() {
      deleteProductClassProducts(rows.map((row) => row.id)).then(() => {
        message.success($t('baseInfo.deleteSuccess'));
        productGridApi.grid?.clearCheckboxRow?.();
        productDeleteDisabled.value = true;
        productGridApi.reload();
      });
    },
  });
}
// endregion

// region 绑定产品抽屉（从右到左展示，物料复选框多选）
interface MaterialOptionItem {
  /** 物料 id（保存关联产品时作为 productId） */
  id?: number;
  /** 物料编号 */
  materialCode: string;
  /** 物料名称 */
  materialName: string;
}

const showBindDrawer = ref(false);
const bindLoading = ref(false);
const bindSaving = ref(false);
/** 物料复选框选项 */
const materialOptions = ref<MaterialOptionItem[]>([]);
/** 已勾选的物料（值为物料编号） */
const checkedMaterialCodes = ref<string[]>([]);
/** 物料查询条件 */
const materialQuery = ref({
  materialCode: '',
  materialName: '',
});

/** 打开绑定产品抽屉并加载物料列表 */
function handleOpenBindDrawer() {
  showBindDrawer.value = true;
  checkedMaterialCodes.value = [];
  loadMaterialOptions();
}

/**
 * 查询物料列表（绑定产品复选框数据源）
 */
function loadMaterialOptions() {
  bindLoading.value = true;
  listUnboundMaterialInfos({
    materialCode: materialQuery.value.materialCode || undefined,
    materialName: materialQuery.value.materialName || undefined,
  })
    .then((response: any) => {
      const results = response?.results || [];
      materialOptions.value = results;
    })
    .finally(() => {
      bindLoading.value = false;
    });
}

/** 物料查询 */
function handleMaterialSearch() {
  loadMaterialOptions();
}

/** 确认绑定：保存产品类型关联的产品 */
function handleBindConfirm() {
  if (checkedMaterialCodes.value.length === 0) {
    message.warning($t('baseInfo.pleaseSelectProduct'));
    return;
  }
  const selected = materialOptions.value
    .filter((item) => checkedMaterialCodes.value.includes(item.materialCode))
    .map((item: any) => ({
      productCode: item.materialCode,
      productId: item.id ?? item.materialCode,
      productName: item.materialName,
    }));
  bindSaving.value = true;
  saveProductClassProducts({
    classId: currentClassRow.value?.id,
    productList: selected,
  })
    .then(() => {
      message.success($t('baseInfo.bindSuccess'));
      handleBindClose();
      productGridApi.reload();
    })
    .finally(() => {
      bindSaving.value = false;
    });
}

/** 关闭绑定产品抽屉 */
function handleBindClose() {
  showBindDrawer.value = false;
  checkedMaterialCodes.value = [];
  materialQuery.value = { materialCode: '', materialName: '' };
}
// endregion
</script>

<template>
  <Page>
    <!-- 查询条件 -->
    <Card class="!mb-4">
      <Form :model="queryParams" layout="inline">
        <FormItem :label="$t('baseInfo.productClassCode')">
          <Input
            v-model:value="queryParams.productClassCode"
            :placeholder="$t('baseInfo.inputProductClassCode')"
            allow-clear
            style="width: 200px"
            @press-enter="handleSearch"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.productClassName')">
          <Input
            v-model:value="queryParams.productClassName"
            :placeholder="$t('baseInfo.inputProductClassName')"
            allow-clear
            style="width: 200px"
            @press-enter="handleSearch"
          />
        </FormItem>
        <FormItem>
          <Button
            type="primary"
            :icon="h(MdiSearch, { class: 'inline-block mr-2' })"
            @click="handleSearch"
          >
            {{ $t('common.search') }}
          </Button>
        </FormItem>
        <FormItem>
          <Button @click="handleReset">
            {{ $t('common.reset') }}
          </Button>
        </FormItem>
      </Form>
    </Card>

    <!-- 产品类型列表 -->
    <Card>
      <Grid>
        <template #toolbar-tools>
          <Button type="primary" @click="handleAdd">
            {{ $t('common.add') }}
          </Button>
        </template>
        <template #action="{ row }">
          <Tooltip>
              <template #title>
                {{ $t('baseInfo.viewProducts') }}
              </template>
              <Button
                :icon="h(MdiEyeOutline, { class: 'inline-block size-6' })"
                type="link"
                @click="handleViewProducts(row)"
                class="mx-2"
              />
            </Tooltip>
            <Tooltip>
              <template #title>
                {{ $t('common.edit') }}
              </template>
              <Button
                :icon="h(MdiEditOutline, { class: 'inline-block size-6' })"
                type="link"
                @click="handleEdit(row)"
                class="mx-2"
              />
            </Tooltip>
            <Tooltip>
              <template #title>
                {{ $t('common.delete') }}
              </template>
              <Button
                :icon="h(MdiLightDelete, { class: 'inline-block size-6' })"
                danger
                type="link"
                @click="handleDelete(row)"
                class="mx-2"
              />
            </Tooltip>
        </template>
      </Grid>
    </Card>

    <!-- 产品类型编辑抽屉 -->
    <Drawer
      v-model:open="showEditDrawer"
      :title="editMode ? $t('common.edit') : $t('common.add')"
      :width="480"
      :footer-style="{ textAlign: 'right' }"
    >
      <Form
        ref="formRef"
        :label-col="{ span: 6 }"
        :model="formData"
        :rules="rules"
        :wrapper-col="{ span: 18 }"
        autocomplete="off"
      >
        <FormItem :label="$t('baseInfo.productClassCode')" name="productClassCode">
          <Input
            v-model:value="formData.productClassCode"
            :max-length="50"
            :placeholder="$t('baseInfo.inputProductClassCode')"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.productClassName')" name="productClassName">
          <Input
            v-model:value="formData.productClassName"
            :max-length="50"
            :placeholder="$t('baseInfo.inputProductClassName')"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.productFeature')" name="remark">
          <Input
            v-model:value="formData.remark"
            :max-length="100"
            :placeholder="$t('baseInfo.inputProductFeature')"
          />
        </FormItem>
      </Form>
      <template #footer>
        <Space>
          <Button @click="handleEditClose">
            {{ $t('common.cancel') }}
          </Button>
          <Button type="primary" @click="handleSubmit">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>

    <!-- 关联产品抽屉：从上向下展开、高度铺满 -->
    <Drawer
      v-model:open="showProductDrawer"
      :title="`${$t('baseInfo.associatedProducts')} - ${currentClassRow?.productClassName ?? ''}`"
      placement="top"
      height="100%"
      :destroy-on-close="true"
      :body-style="{ padding: '16px' }"
    >
      <ProductGrid>
        <template #toolbar-tools>
          <Space :size="8">
            <Button type="primary" @click="handleOpenBindDrawer">
              {{ $t('baseInfo.bindProduct') }}
            </Button>
            <Button
              danger
              :disabled="productDeleteDisabled"
              @click="handleDeleteProducts"
            >
              {{ $t('common.delete') }}
            </Button>
          </Space>
        </template>
      </ProductGrid>
    </Drawer>

    <!-- 绑定产品抽屉：从右到左展示，物料复选框多选 -->
    <Drawer
      v-model:open="showBindDrawer"
      :title="$t('baseInfo.bindProduct')"
      :width="680"
      :footer-style="{ textAlign: 'right' }"
    >
      <Form :model="materialQuery" layout="inline" class="mb-4">
        <FormItem :label="$t('baseInfo.materialCode')">
          <Input
            v-model:value="materialQuery.materialCode"
            allow-clear
            style="width: 140px"
            @press-enter="handleMaterialSearch"
          />
        </FormItem>
        <FormItem :label="$t('baseInfo.materialName')">
          <Input
            v-model:value="materialQuery.materialName"
            allow-clear
            style="width: 140px"
            @press-enter="handleMaterialSearch"
          />
        </FormItem>
        <FormItem>
          <Button
            type="primary"
            :icon="h(MdiSearch, { class: 'inline-block mr-2' })"
            @click="handleMaterialSearch"
          >
            {{ $t('common.search') }}
          </Button>
        </FormItem>
      </Form>
      <Spin :spinning="bindLoading">
        <div class="max-h-[calc(100vh-200px)] overflow-y-auto">
          <CheckboxGroup
            v-model:value="checkedMaterialCodes"
            class="flex flex-col gap-2"
          >
            <Checkbox
              v-for="item in materialOptions"
              :key="item.materialCode"
              :value="item.materialCode"
            >
              {{ item.materialCode }}（{{ item.materialName }}）
            </Checkbox>
          </CheckboxGroup>
        </div>
      </Spin>
      <template #footer>
        <Space>
          <Button @click="handleBindClose">
            {{ $t('common.cancel') }}
          </Button>
          <Button type="primary" :loading="bindSaving" @click="handleBindConfirm">
            {{ $t('common.confirm') }}
          </Button>
        </Space>
      </template>
    </Drawer>
  </Page>
</template>
