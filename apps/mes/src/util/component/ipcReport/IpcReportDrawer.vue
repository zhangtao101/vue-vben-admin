<script lang="ts" setup>
import type { VxeGridProps } from '#/adapter/vxe-table';

import { computed, ref, watch } from 'vue';
import { hiprint } from 'vue-plugin-hiprint';

import { $t } from '@vben/locales';
import { useAccessStore } from '@vben/stores';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Checkbox,
  Col,
  Divider,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  Radio,
  RadioGroup,
  Row,
  Select,
  Space,
  Spin,
  Table,
  Upload,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  createIpcReport,
  deleteIpcReportFile,
  fetchIpcReportDetail,
  fetchSendFormDetail,
  getCheckNumber,
  getIqcItemList,
  queryPrintTemplateDetails,
  saveIpcReportFile,
  updateIpcReport,
} from '#/api';

import MaterialSelectDrawer from './MaterialSelectDrawer.vue';

// Props
const props = defineProps<{
  id: any;
  mode: 'create' | 'update' | 'view';
  visible: boolean;
}>();

// Emits
const emit = defineEmits<{
  success: [];
  'update:visible': [value: boolean];
}>();

// 表单数据
const formData = ref<any>({
  checkResult: undefined,
  judgeTime: '',
  receiveNumber: '',
  checkNumber: '',
  qualifiedNumber: '',
  notQualifiedNumber: '',
  manufacturerName: '',
  sendFormCode: '',
  materialCode: '',
  materialName: '',
  sendDate: '',
  remark: '',
  detailList: [],
  itemResults: [],
  iqcFlaw: {
    isOther: 1,
    fatalFlaw: '',
    seriousFlaw: '',
    minorFlaw: '',
    samplePlan: '',
    remark: '',
    sampleStandard: [],
  },
  type: 1,
});

// 质检结论选项
const checkResultOptions = [
  { value: 1, label: $t('storeManagement.inspectionSlip.qualified') },
  { value: 2, label: $t('storeManagement.inspectionSlip.unqualified') },
  { value: 3, label: $t('storeManagement.inspectionSlip.concessionAccept') },
  { value: 4, label: $t('storeManagement.inspectionSlip.emergencyRelease') },
];

// 检验判定选项
const judgeResultOptions = [
  { value: 1, label: $t('storeManagement.ipcReport.qualified') },
  { value: 0, label: $t('storeManagement.ipcReport.unqualified') },
];

// 受损程度选项
const flawResultOptions = [
  { value: 1, label: $t('storeManagement.ipcReport.fatal') },
  { value: 2, label: $t('storeManagement.ipcReport.serious') },
  { value: 3, label: $t('storeManagement.ipcReport.minor') },
];

// 抽样检验计划选项
const samplePlanOptions = [
  { value: 1, label: $t('storeManagement.ipcReport.normal') },
  { value: 2, label: $t('storeManagement.ipcReport.tightened') },
  { value: 3, label: $t('storeManagement.ipcReport.reduced') },
  { value: 4, label: $t('storeManagement.ipcReport.full') },
];

// IQC 检验报告打印模板编号
const PRINT_TEMPLATE_CODE = 'IQC质检报告';

// 打印中状态
const printing = ref(false);

// 抽样依据和标准复选框值
const SAMPLE_STANDARD_VALUES = [1, 2, 3];

// 是否显示标准选项
const showGbStandard = ref(true);

// 物料选择抽屉
const materialSelectVisible = ref(false);

// 加载状态
const loading = ref(false);

// 文件上传列表（Upload 组件展示用）
const uploadFileList = ref<any[]>([]);

// 上传成功的文件列表（提交附件时以此为准）
const successFileList = ref<any[]>([]);

// 上传接口地址
const uploadAction = `/ht/${import.meta.env.VITE_GLOB_MES_FILE}/iqc/uploadFile`;

// Access store
const accessStore = useAccessStore();

// 标题
const title = computed(() => {
  switch (props.mode) {
    case 'create': {
      return $t('storeManagement.ipcReport.add');
    }
    case 'update': {
      return $t('common.edit');
    }
    case 'view': {
      return $t('common.view');
    }
    default: {
      return '';
    }
  }
});

// 是否只读
const readonly = computed(() => props.mode === 'view');

// 监听visible变化
watch(
  () => props.visible,
  (val) => {
    if (val) {
      if (props.mode === 'create') {
        resetForm();
      } else if (props.id) {
        loadDetail();
      }
    } else {
      // 关闭抽屉时清空文件列表，避免再次打开时残留
      uploadFileList.value = [];
      successFileList.value = [];
    }
  },
);

// 重置表单
function resetForm() {
  formData.value = {
    checkResult: undefined,
    judgeTime: '',
    receiveNumber: '',
    checkNumber: '',
    qualifiedNumber: '',
    notQualifiedNumber: '',
    manufacturerName: '',
    sendFormCode: '',
    materialCode: '',
    materialName: '',
    sendDate: '',
    remark: '',
    detailList: [],
    itemResults: [],
    iqcFlaw: {
      isOther: 1,
      fatalFlaw: '',
      seriousFlaw: '',
      minorFlaw: '',
      samplePlan: '',
      remark: '',
      sampleStandard: [],
    },
    type: 1,
  };
  uploadFileList.value = [];
  successFileList.value = [];
  loadIqcItems();
}

// 加载IQC检验项
function loadIqcItems() {
  getIqcItemList().then((data: any) => {
    if (data) {
      formData.value.itemResults = data.map((item: any) => ({
        ...item,
        itemCodeName: item.itemName,
      }));
    }
  });
}

// 加载详情
function loadDetail() {
  loading.value = true;
  fetchIpcReportDetail(props.id)
    .then((res: any) => {
      formData.value = res;
      showGbStandard.value = res.iqcFlaw?.isOther === 1;
      // 加载附件
      if (res.fileList && res.fileList.length > 0) {
        uploadFileList.value = res.fileList.map((item: any) => ({
          id: item.id,
          name: item.fileName,
          url: item.fileUrl,
          fileName: item.fileName,
        }));
        // 详情返回的均为已上传成功的文件，同步到成功列表
        successFileList.value = [...uploadFileList.value];
      }
    })
    .finally(() => {
      loading.value = false;
    });
}

// 选择物料
function handleSelectMaterial() {
  materialSelectVisible.value = true;
}

// 物料选择确认
function handleMaterialConfirm(data: any) {
  // 处理单选或多选的数据
  const selectedData = Array.isArray(data.selectedRows)
    ? data.selectedRows
    : [data];

  // 检查是否选择了多条记录,验证必须满足三个条件:
  // 1. 同一个送检单
  // 2. 同一个供应厂商
  // 3. 同一个材料编号
  if (selectedData.length > 1) {
    const firstRow = selectedData[0];
    const firstFormCode = firstRow.formCode.split('-')[0];

    for (let i = 1; i < selectedData.length; i++) {
      const row = selectedData[i];
      const currentFormCode = row.formCode.split('-')[0];

      if (
        currentFormCode !== firstFormCode ||
        row.manufacturerName !== firstRow.manufacturerName ||
        row.materialCode !== firstRow.materialCode
      ) {
        message.warning($t('storeManagement.ipcReport.sameMaterialWarning'));
        return;
      }
    }
  }

  // 先将receiveNumber初始化为0,后面累加
  formData.value.receiveNumber = 0;

  // 质检信息赋值 - 先赋值基础信息
  formData.value.manufacturerName = data.manufacturerName;
  formData.value.materialCode = data.materialCode;
  formData.value.materialName = data.materialName;
  formData.value.sendDate = data.sendDate;
  formData.value.sendFormCode = data.formCode.split('-')[0];
  formData.value.unit = data.unit;
  formData.value.checkResult = '';
  formData.value.qualifiedNumber = '';

  // 对选中的每一行进行处理
  selectedData.forEach((item: any) => {
    item.notQualifiedNumber =
      Number(item.receiveNumber) - Number(item.qualifiedNumber);
  });

  // 根据送检单号获取详情数据，填充 detailList
  const params = {
    sendFormCode: data.formCode.split('-')[0],
    materialCode: data.materialCode,
    manufacturerName: data.manufacturerName,
  };

  fetchSendFormDetail(params).then((res: any) => {
    formData.value.detailList = res;

    // 累加送检数量
    for (let j = 0; j < formData.value.detailList.length; j++) {
      formData.value.receiveNumber += Number(
        formData.value.detailList[j].receiveNumber || 0,
      );
    }

    // 调用getCheckNumber接口获取抽检数量
    getCheckNumber(formData.value.receiveNumber).then((response: any) => {
      formData.value.checkNumber = response;
    });

    // 对detailList进行处理
    formData.value.detailList.forEach((item: any) => {
      item.notQualifiedNumber =
        Number(item.receiveNumber) - Number(item.qualifiedNumber || 0);
      item.sendFormId = item.id;
      delete item.id;
    });

    // 判断是否是用户选中的记录,添加selected标识
    const result = formData.value.detailList.map((item: any) =>
      selectedData.some((item1: any) => item1.id === item.sendFormId)
        ? { ...item, selected: true }
        : { ...item, selected: false },
    );
    formData.value.detailList = result;

    // 将选中的记录排在前面
    formData.value.detailList.sort((a: any, b: any) => b.selected - a.selected);
  });

  // 不合格数量 = 送检数量 - 合格数量
  formData.value.notQualifiedNumber =
    Number(formData.value.receiveNumber) -
    Number(formData.value.qualifiedNumber || 0);
}

// 合格数量变化
function handleQualifiedNumberChange(value: number | string) {
  if (formData.value.receiveNumber) {
    // 不合格数量 = 送检数量 - 合格数量
    formData.value.notQualifiedNumber =
      Number(formData.value.receiveNumber) - (Number(value) || 0);
  }
}

// 质检结论变化，合格/让步接收/紧急放行回填合格数量，不合格清零
function handleCheckResultChange(value: any) {
  if (value === undefined || value === null) {
    return;
  }
  // 不合格（2）时合格数量清零，其余结论按送检数量回填
  const qualifiedNumber = value === 2 ? 0 : formData.value.receiveNumber;
  formData.value.qualifiedNumber = qualifiedNumber;
  handleQualifiedNumberChange(qualifiedNumber);
  // 明细表格每行同步，不合格清零，否则取该行抽检数量
  // 先回读表格，保留用户手工填写的批号等字段，避免被旧值覆盖
  syncDetailFromGrid();
  formData.value.detailList.forEach((record: any) => {
    record.qualifiedNumber = value === 2 ? 0 : record.checkNumber;
    handleDetailQualifiedChange(record);
  });
  // 批量赋值后刷新表格，保证合格数量输入框与不合格数量同步
  syncDetailGrid();
}

// 详情表格合格数量变化
function handleDetailQualifiedChange(record: any) {
  record.notQualifiedNumber =
    Number(record.receiveNumber) - Number(record.qualifiedNumber || 0);
}

// 标准切换
function handleStandardChange(e: any) {
  showGbStandard.value = e.target.value === 1;
}

// 抽检依据和标准变化
function handleSampleStandardChange(checkedValues: any) {
  formData.value.iqcFlaw.sampleStandard = checkedValues;
}

// 关闭抽屉
function handleClose() {
  emit('update:visible', false);
}

// 文件上传成功
function handleUploadSuccess({ code, data, msg}: any) {
  if (code === 200 && data) {
    // 上传成功的文件单独存放，提交附件时只取该列表
    successFileList.value.push({
      id: data.id,
      name: data.fileName,
      url: data.fileUrl,
      fileName: data.fileName,
    });
    message.success($t('common.successfulOperation'));
  } else {
    message.error(msg || $t('common.operationFailure'));
  }
}

// 文件上传失败
function handleUploadError() {
  message.error($t('common.operationFailure'));
}

// 删除文件
function handleDeleteFile(fileId: string) {
  // 删除前二次确认
  Modal.confirm({
    cancelText: $t('common.cancel'),
    content: $t('storeManagement.ipcReport.confirmDeleteFile'),
    okText: $t('common.confirm'),
    okType: 'danger',
    title: $t('common.prompt'),
    onOk: () => {
      deleteIpcReportFile(fileId).then(() => {
        uploadFileList.value = uploadFileList.value.filter(
          (item: any) => item.id !== fileId,
        );
        successFileList.value = successFileList.value.filter(
          (item: any) => item.id !== fileId,
        );
        message.success($t('common.successfulOperation'));
      });
    },
  });
}

/**
 * 提交前校验：质检结论必填，合格数量需 >= 0
 * @returns {boolean} 校验通过返回 true，否则提示并返回 false
 * @since 2026-10-12 10:00:00
 */
function validateBeforeSubmit() {
  const { checkResult, qualifiedNumber } = formData.value;
  // 质检结论必须有值
  if (checkResult === undefined || checkResult === null || checkResult === '') {
    message.warning($t('storeManagement.ipcReport.selectCheckResult'));
    return false;
  }
  // 合格数量不能为空且不能小于 0
  const number = Number(qualifiedNumber);
  if (
    qualifiedNumber === undefined ||
    qualifiedNumber === null ||
    qualifiedNumber === '' ||
    Number.isNaN(number) ||
    number < 0
  ) {
    message.warning($t('storeManagement.ipcReport.qualifiedNumberInvalid'));
    return false;
  }
  return true;
}

// 提交审核
function handleSubmit() {
  if (!validateBeforeSubmit()) {
    return;
  }
  formData.value.type = 2;
  // 保存附件信息，仅取上传成功的文件
  const fileParams = successFileList.value.map((item: any) => ({
    formId: props.mode === 'create' ? '' : props.id,
    filePath: item.fileName,
    fileUrl: item.url,
  }));

  if (fileParams.length > 0) {
    saveIpcReportFile(fileParams).then(() => {
      submitForm();
    });
  } else {
    submitForm();
  }
}

// 提交表单
function submitForm() {
  // 表格内编辑的明细不在 formData 里，提交前先从表格回读
  syncDetailFromGrid();
  const api = props.mode === 'create' ? createIpcReport : updateIpcReport;
  api(formData.value).then(() => {
    message.success($t('common.successfulOperation'));
    emit('success');
    handleClose();
  });
}

// 保存（不提交审核）
function handleSave() {
  formData.value.type = 1;
  submitForm();
}

/**
 * 将选项字段展平为模板勾选框可绑定的布尔值
 * 例如选中 1.0（value=1）时生成 iqcFlaw_minorFlaw_1 = true，
 * 同组其余选项（iqcFlaw_minorFlaw_2/3）为 false
 * @param {Record<string, any>} target 结果对象
 * @param {string} field 字段名（如 minorFlaw）
 * @param {any[]} values 该字段全部可选值
 * @param {any} current 当前值，数组表示多选（复选框组）
 * @returns {void} 无返回值，结果写入 target
 * @since 2026-10-14 10:00:00
 */
function fillOptionFlags(
  target: Record<string, any>,
  field: string,
  values: any[],
  current: any,
  prefix = 'iqcFlaw',
) {
  const selected = Array.isArray(current)
    ? current.map((item: any) => String(item))
    : [String(current)];

  values.forEach((value: any) => {
    const key = prefix ? `${prefix}_${field}_${value}` : `${field}_${value}`;
    target[key] = selected.includes(String(value)) ? 1 : 0;
  });
}

/**
 * 组装 IQC 检验报告打印数据
 * 数据来源为当前 formData，选项类字段额外展平供模板勾选框绑定
 * @returns {Record<string, any>} 打印模板所需的数据对象
 * @since 2026-10-14 10:00:00
 */
function buildPrintData() {
  const data = formData.value || {};
  const flaw: any = data.iqcFlaw || {};
  const printData: Record<string, any> = {
    ...data,
    // 质检详情表格数据
    detailList: data.detailList || [],
    // 检验项表格数据
    itemResults: data.itemResults || [],
    // 抽样标准：国标/其他
    iqcFlaw_isOther: flaw.isOther,
    // 抽样标准描述（其他时填写的备注）
    iqcFlaw_remark: flaw.remark,
    // 致命/严重/轻微缺陷的选中数值
    iqcFlaw_fatalFlaw: flaw.fatalFlaw,
    iqcFlaw_seriousFlaw: flaw.seriousFlaw,
    iqcFlaw_minorFlaw: flaw.minorFlaw,
    // 打印时间
    printTime: dayjs().format('YYYY-MM-DD HH:mm:ss'),
  };

  // 国标/其他（1 国标，0 其他）
  fillOptionFlags(printData, 'isOther', [1, 0], flaw.isOther);
  // 致命缺陷：0
  fillOptionFlags(printData, 'fatalFlaw', [1], flaw.fatalFlaw);
  // 严重缺陷：0.015 / 0.2 / 0.4 / 0.65
  fillOptionFlags(printData, 'seriousFlaw', [4, 1, 2, 3], flaw.seriousFlaw);
  // 轻微缺陷：1.0 / 1.5 / 2.5
  fillOptionFlags(printData, 'minorFlaw', [1, 2, 3], flaw.minorFlaw);
  // 抽样检验计划：正常 / 加严 / 放宽 / 100%
  fillOptionFlags(
    printData,
    'samplePlan',
    samplePlanOptions.map((item) => item.value),
    flaw.samplePlan,
  );
  // 抽检依据和标准：IQC 抽样标准 / PAS / 样品（多选）
  fillOptionFlags(
    printData,
    'sampleStandard',
    SAMPLE_STANDARD_VALUES,
    flaw.sampleStandard,
  );
  // 质检结论：合格 / 不合格 / 让步接收 / 紧急放行（顶层字段，无 iqcFlaw 前缀）
  fillOptionFlags(
    printData,
    'checkResult',
    checkResultOptions.map((item: any) => item.value),
    data.checkResult,
    '',
  );

  return printData;
}

// 打印
function handlePrint() {
  // 打印数据取自 formData，先回读表格内编辑的明细
  syncDetailFromGrid();
  printing.value = true;
  queryPrintTemplateDetails(PRINT_TEMPLATE_CODE)
    .then((res: any) => {
      const templateRef = JSON.parse(res.printData);
      const hiprintTemplate = new hiprint.PrintTemplate({
        template: templateRef,
      });
      hiprintTemplate.print(buildPrintData(), {
        leftOffset: -1,
        topOffset: -1,
      });
    })
    .catch(() => {
      message.error($t('storeManagement.ipcReport.printTemplateFailed'));
    })
    .finally(() => {
      printing.value = false;
    });
}

// 质检详情表格列
const detailColumns: any[] = [
  {
    title: $t('storeManagement.labelPrint.materialCode'),
    field: 'materialCode',
    minWidth: 120,
  },
  {
    title: $t('storeManagement.labelPrint.materialName'),
    field: 'materialName',
    minWidth: 220,
  },
  {
    title: $t('storeManagement.ipcReport.receiveNumber'),
    field: 'checkNumber',
    minWidth: 80,
  },
  {
    title: $t('storeManagement.labelPrint.unit'),
    field: 'unit',
    minWidth: 60,
  },
  {
    title: $t('storeManagement.labelPrint.labelCode'),
    field: 'labelCode',
    minWidth: 140,
  },
  {
    title: $t('storeManagement.labelPrint.manufacturerName'),
    field: 'manufacturerName',
    minWidth: 150,
  },
  {
    title: $t('storeManagement.ipcReport.batchCode'),
    field: 'batchCode',
    minWidth: 100,
    slots: { default: 'batchCode' },
    fixed: 'right',
  },
  {
    title: $t('storeManagement.labelPrint.contractCode'),
    field: 'contractCode',
    minWidth: 100,
  },
  {
    title: $t('storeManagement.ipcReport.qualifiedNumber'),
    field: 'qualifiedNumber',
    minWidth: 120,
    slots: { default: 'qualifiedNumber' },
    fixed: 'right',
  },
  {
    title: $t('storeManagement.ipcReport.notQualifiedNumber'),
    field: 'notQualifiedNumber',
    minWidth: 120,
    slots: { default: 'notQualifiedNumber' },
  },
];

// 质检详情表格配置：数据由 detailList 同步，不分页
const detailGridOptions: VxeGridProps<any> = {
  align: 'center',
  border: true,
  columns: detailColumns,
  data: [],
  height: 250,
  pagerConfig: {
    enabled: false,
  },
  showOverflow: 'title',
  stripe: true,
  toolbarConfig: {
    custom: false,
    refresh: false,
    zoom: false,
  },
};

const [DetailGrid, detailGridApi] = useVbenVxeGrid({
  gridOptions: detailGridOptions,
});

/**
 * 将表单中的明细数据同步到表格
 * @since 2026-11-03 10:00:00
 */
function syncDetailGrid() {
  detailGridApi.setGridOptions({
    data: [...(formData.value.detailList || [])],
  });
}

/**
 * 提交、打印前从表格回读明细数据
 * vben 网格渲染时会对 data 做深拷贝，表格内编辑的批号、合格数量
 * 不会写回 formData.detailList，需要在此手动同步
 * @since 2026-11-03 10:00:00
 */
function syncDetailFromGrid() {
  const grid: any = (detailGridApi as any).grid;
  const fullData = grid?.getTableData?.()?.fullData;
  if (!Array.isArray(fullData)) {
    return;
  }
  formData.value.detailList = fullData.map((row: any) => {
    const copy = { ...row };
    // 剔除 vxe 追加的内部字段，避免提交多余数据
    delete copy._X_ROW_KEY;
    return copy;
  });
}

/**
 * 刷新指定明细行，用于合格数量变更后同步不合格数量列
 * @param {any} record 当前行数据
 * @since 2026-11-03 10:00:00
 */
function refreshDetailRow(record: any) {
  const grid: any = (detailGridApi as any).grid;
  if (grid && typeof grid.updateData === 'function') {
    grid.updateData([record]);
    return;
  }
  syncDetailGrid();
}

// 明细数据整体替换（新增选择送检单、编辑回填）后同步表格
watch(
  () => formData.value.detailList,
  () => {
    syncDetailGrid();
  },
);

// 检验项表格列
const itemColumns = [
  {
    title: $t('storeManagement.ipcReport.itemCodeName'),
    dataIndex: 'itemCodeName',
    width: 100,
  },
  {
    title: $t('storeManagement.ipcReport.itemCheckResult'),
    dataIndex: 'checkResult',
    width: 300,
  },
  {
    title: $t('storeManagement.ipcReport.judgeResult'),
    dataIndex: 'judgeResult',
    width: 120,
  },
  {
    title: $t('storeManagement.ipcReport.flawResult'),
    dataIndex: 'flawResult',
    width: 120,
  },
];
</script>

<template>
  <Drawer
    :open="visible"
    :title="title"
    :width="1200"
    @close="handleClose"
    :footer-style="{ textAlign: 'right' }"
  >
    <Spin :spinning="loading">
      <Divider orientation="left">
        {{ $t('storeManagement.ipcReport.iqcInfo') }}
      </Divider>
      <Form
        class="compact-form"
        :model="formData"
        :label-col="{ span: 6 }"
        :wrapper-col="{ span: 16 }"
      >
        <Row :gutter="16">
          <Col :span="8">
            <FormItem
              :label="$t('storeManagement.ipcReport.checkResult')"
              :required="!readonly"
            >
              <Select
                v-model:value="formData.checkResult"
                :placeholder="$t('common.pleaseSelect')"
                :options="checkResultOptions"
                :disabled="readonly"
                @change="handleCheckResultChange"
              />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem :label="$t('storeManagement.ipcReport.judgeTime')">
              <Input v-model:value="formData.judgeTime" disabled />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem :label="$t('storeManagement.ipcReport.receiveNumber')">
              <Input v-model:value="formData.receiveNumber" disabled />
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="8">
            <FormItem :label="$t('storeManagement.ipcReport.checkNumber')">
              <InputNumber
                v-model:value="formData.checkNumber"
                :disabled="readonly"
                style="width: 100%"
              />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem
              :label="$t('storeManagement.ipcReport.qualifiedNumber')"
              :required="!readonly"
            >
              <InputNumber
                v-model:value="formData.qualifiedNumber"
                :disabled="readonly"
                :max="formData.receiveNumber"
                :min="0"
                style="width: 100%"
                @change="handleQualifiedNumberChange"
              />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem
              :label="$t('storeManagement.ipcReport.notQualifiedNumber')"
            >
              <Input v-model:value="formData.notQualifiedNumber" disabled />
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="8">
            <FormItem
              :label="$t('storeManagement.labelPrint.manufacturerName')"
            >
              <Input v-model:value="formData.manufacturerName" disabled />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem :label="$t('storeManagement.ipcReport.sendFormCode')">
              <Input v-model:value="formData.sendFormCode" disabled />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem
              :label="$t('storeManagement.labelPrint.materialCode')"
              :required="!readonly && mode === 'create'"
            >
              <Input
                v-model:value="formData.materialCode"
                :disabled="readonly || mode !== 'create'"
              >
                <template v-if="!readonly && mode === 'create'" #suffix>
                  <Button
                    size="small"
                    type="primary"
                    @click="handleSelectMaterial"
                  >
                    {{ $t('storeManagement.labelPrint.choose') }}
                  </Button>
                </template>
              </Input>
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="8">
            <FormItem :label="$t('storeManagement.labelPrint.materialName')">
              <Input v-model:value="formData.materialName" disabled />
            </FormItem>
          </Col>
          <Col :span="8">
            <FormItem :label="$t('storeManagement.ipcReport.sendDate')">
              <Input v-model:value="formData.sendDate" disabled />
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="24">
            <FormItem
              :label="$t('storeManagement.ipcReport.remark')"
              :label-col="{ span: 2 }"
              :wrapper-col="{ span: 20 }"
            >
              <Input.TextArea
                v-model:value="formData.remark"
                :disabled="readonly"
                :maxlength="100"
                :rows="3"
              />
            </FormItem>
          </Col>
        </Row>
      </Form>

      <Divider orientation="left">
        {{ $t('storeManagement.ipcReport.iqcDetail') }}
      </Divider>
      <DetailGrid>
        <template #batchCode="{ row }">
          <Input
            v-model:value="row.batchCode"
            :disabled="readonly"
            :maxlength="50"
            style="width: 100%"
          />
        </template>
        <template #qualifiedNumber="{ row }">
          <InputNumber
            v-model:value="row.qualifiedNumber"
            :max="row.checkNumber"
            :min="0"
            :disabled="readonly"
            style="width: 100%"
            @blur="refreshDetailRow(row)"
            @change="handleDetailQualifiedChange(row)"
          />
        </template>
        <template #notQualifiedNumber="{ row }">
          {{ Number(row.checkNumber) - Number(row.qualifiedNumber || 0) }}
        </template>
      </DetailGrid>

      <Divider orientation="left">
        {{ $t('storeManagement.ipcReport.sampleStandard') }}
      </Divider>
      <Form
        class="compact-form"
        :model="formData.iqcFlaw"
        :label-col="{ span: 8 }"
        :wrapper-col="{ span: 16 }"
      >
        <Row :gutter="16">
          <Col :span="24">
            <FormItem :label-col="{ span: 4 }" :wrapper-col="{ span: 20, offset: 4 }">
              <RadioGroup
                v-model:value="formData.iqcFlaw.isOther"
                :disabled="readonly"
                @change="handleStandardChange"
              >
                <Radio :value="1">
                  {{ $t('storeManagement.ipcReport.gbStandard') }}
                </Radio>
                <Radio :value="0">
                  {{ $t('storeManagement.ipcReport.other') }}
                </Radio>
              </RadioGroup>
            </FormItem>
          </Col>
        </Row>
        <template v-if="showGbStandard">
          <Row :gutter="16">
            <Col :span="24">
              <FormItem
                :label="$t('storeManagement.ipcReport.fatalFlaw')"
                :label-col="{ span: 4 }"
                :wrapper-col="{ span: 20 }"
              >
                <RadioGroup
                  v-model:value="formData.iqcFlaw.fatalFlaw"
                  :disabled="readonly"
                >
                  <Radio :value="1">0</Radio>
                </RadioGroup>
              </FormItem>
            </Col>
          </Row>
          <Row :gutter="16">
            <Col :span="24">
              <FormItem
                :label="$t('storeManagement.ipcReport.seriousFlaw')"
                :label-col="{ span: 4 }"
                :wrapper-col="{ span: 20 }"
              >
                <RadioGroup
                  v-model:value="formData.iqcFlaw.seriousFlaw"
                  :disabled="readonly"
                >
                  <Radio :value="4">0.015</Radio>
                  <Radio :value="1">0.2</Radio>
                  <Radio :value="2">0.4</Radio>
                  <Radio :value="3">0.65</Radio>
                </RadioGroup>
              </FormItem>
            </Col>
          </Row>
          <Row :gutter="16">
            <Col :span="24">
              <FormItem
                :label="$t('storeManagement.ipcReport.minorFlaw')"
                :label-col="{ span: 4 }"
                :wrapper-col="{ span: 20 }"
              >
                <RadioGroup
                  v-model:value="formData.iqcFlaw.minorFlaw"
                  :disabled="readonly"
                >
                  <Radio :value="1">1.0</Radio>
                  <Radio :value="2">1.5</Radio>
                  <Radio :value="3">2.5</Radio>
                </RadioGroup>
              </FormItem>
            </Col>
          </Row>
        </template>
        <Row v-else :gutter="16">
          <Col :span="24">
            <FormItem :label-col="{ span: 4 }" :wrapper-col="{ span: 20, offset: 2 }">
              <Input.TextArea
                v-model:value="formData.iqcFlaw.remark"
                :disabled="readonly"
                :maxlength="100"
                :rows="3"
              />
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="24">
            <FormItem
              :label="$t('storeManagement.ipcReport.samplePlan')"
              :label-col="{ span: 4 }"
              :wrapper-col="{ span: 20 }"
            >
              <RadioGroup
                v-model:value="formData.iqcFlaw.samplePlan"
                :disabled="readonly"
              >
                <Radio
                  v-for="item in samplePlanOptions"
                  :key="item.value"
                  :value="item.value"
                >
                  {{ item.label }}
                </Radio>
              </RadioGroup>
            </FormItem>
          </Col>
        </Row>
        <Row :gutter="16">
          <Col :span="24">
            <FormItem
              :label="$t('storeManagement.ipcReport.sampleStandard')"
              :label-col="{ span: 4 }"
              :wrapper-col="{ span: 20 }"
            >
              <Checkbox.Group
                v-model:value="formData.iqcFlaw.sampleStandard"
                :disabled="readonly"
                @change="handleSampleStandardChange"
              >
                <Checkbox value="1">
                  {{ $t('storeManagement.ipcReport.iqcStandard') }}
                </Checkbox>
                <Checkbox value="2">
                  {{ $t('storeManagement.ipcReport.pasStandard') }}
                </Checkbox>
                <Checkbox value="3">
                  {{ $t('storeManagement.ipcReport.sample') }}
                </Checkbox>
              </Checkbox.Group>
            </FormItem>
          </Col>
        </Row>
      </Form>

      <Divider orientation="left">
        {{ $t('storeManagement.ipcReport.checkItem') }}
      </Divider>
      <Table
        :columns="itemColumns"
        :data-source="formData.itemResults"
        :pagination="false"
        size="small"
        bordered
      >
        <template #bodyCell="{ column, record }">
          <template v-if="column.dataIndex === 'checkResult'">
            <Input.TextArea
              v-model:value="record.checkResult"
              :disabled="readonly"
              :rows="1"
            />
          </template>
          <template v-else-if="column.dataIndex === 'judgeResult'">
            <Select
              v-model:value="record.judgeResult"
              :options="judgeResultOptions"
              :disabled="readonly"
              style="width: 100%"
            />
          </template>
          <template v-else-if="column.dataIndex === 'flawResult'">
            <Select
              v-model:value="record.flawResult"
              :options="flawResultOptions"
              :disabled="readonly"
              :placeholder="$t('common.pleaseSelect')"
              style="width: 100%"
              allow-clear
            />
          </template>
        </template>
      </Table>

      <Divider orientation="left">
        {{ $t('storeManagement.ipcReport.attachment') }}
      </Divider>
      <Upload
        v-model:file-list="uploadFileList"
        :action="uploadAction"
        :headers="{ Authorization: `${accessStore.accessToken}` }"
        :disabled="readonly"
        :max-count="10"
        :show-upload-list="false"
        multiple
        @success="handleUploadSuccess"
        @error="handleUploadError"
      >
        <Button :disabled="readonly">
          <template #icon>
            <Icon icon="mdi:cloud-upload" />
          </template>
          {{ $t('common.upload') }}
        </Button>
      </Upload>

      <!-- 文件列表 -->
      <div v-if="successFileList.length > 0" class="!mt-4">
        <Table
          :columns="[
            { title: '文件名', dataIndex: 'name', width: 200 },
            {
              title: $t('common.operation'),
              dataIndex: 'operation',
              width: 100,
            },
          ]"
          :data-source="successFileList"
          :pagination="false"
          size="small"
          bordered
        >
          <template #bodyCell="{ column, record }">
            <template v-if="column.dataIndex === 'operation'">
              <Button
                v-if="!readonly"
                type="link"
                danger
                size="small"
                @click="handleDeleteFile(record.id)"
              >
                <template #icon>
                  <Icon icon="mdi:delete" />
                </template>
              </Button>
            </template>
          </template>
        </Table>
      </div>

      <!-- 物料选择抽屉 -->
      <MaterialSelectDrawer
        v-model:visible="materialSelectVisible"
        @confirm="handleMaterialConfirm"
      />
    </Spin>

    <template #footer>
      <Space>
        <Button
          v-if="mode === 'view'"
          type="primary"
          :loading="printing"
          @click="handlePrint"
        >
          {{ $t('common.print') }}
        </Button>
        <Button v-if="mode !== 'view'" type="primary" @click="handleSubmit">
          {{ $t('storeManagement.ipcReport.submitAudit') }}
        </Button>
        <Button v-if="mode !== 'view'" type="default" @click="handleSave">
          {{ $t('common.confirm') }}
        </Button>
        <Button v-if="mode !== 'view'" @click="resetForm">
          {{ $t('common.reset') }}
        </Button>
        <Button @click="handleClose">{{ $t('common.cancel') }}</Button>
      </Space>
    </template>
  </Drawer>
</template>

<style scoped>
/* 质检表单：收紧行高，缩小表单项上下间距 */
.compact-form :deep(.ant-form-item) {
  margin-bottom: 8px;
}

.compact-form :deep(.ant-form-item-control-input) {
  min-height: 24px;
}

.compact-form :deep(.ant-radio-wrapper),
.compact-form :deep(.ant-checkbox-wrapper) {
  line-height: 24px;
}
</style>
