<script setup lang="ts">
/**
 * [INPUT]: 依赖包装作业 API、工单/材料/用户选择抽屉、VXE Grid 适配层与 #/store 的表单状态持久化
 * [OUTPUT]: 对外提供蔬菜包装工序步骤组件，支持产线与工单选择恢复
 * [POS]: IPC 作业平台 steps 组件，负责包装工单、操作员、材料与报工交互
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 17:50:49
 */
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { SysUserItem } from '#/api';

import { computed, onMounted, reactive, ref } from 'vue';
import { hiprint } from 'vue-plugin-hiprint';

import {
  Button,
  Col,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Select,
  Switch,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  cancelCartInput,
  cancelPerformance,
  cartInput,
  getLoadingLotList,
  getPrintContent,
  listFeedBySheet,
  queryPrintTemplateDetails,
  queryWorkSheetInfo,
  registerPerformance,
  searchSubLineByProcessCode,
  startOrEndWork,
} from '#/api';
import { $t } from '#/locales';
import { usePackagingOperationStore } from '#/store';
import MaterialLoadingDrawer from '#/util/component/drawers/MaterialLoadingDrawer.vue';
import UserSelectDrawer from '#/util/component/drawers/UserSelectDrawer.vue';
import WorkSheetSelectDrawer from '#/util/component/drawers/WorkSheetSelectDrawer.vue';
import { formatThousands } from '#/util/index.js';

import WeightMeasureList from './weightMeasureList.vue';

/**
 * 工序步骤组件标准入参（与作业平台其它 steps 组件保持一致）
 */
const props = defineProps({
  functionId: { type: Number, default: 0 },
  workstationCode: { type: String, default: '' },
  /** 工序编号，由外部传入 */
  processCode: { type: String, default: '' },
});

// region 1.1 左侧：工单信息表单
const lineOptions = ref<Array<{ id: any; label: string; value: string }>>([]);
const selectedId = ref<any>('');

/**
 * 加载产线（子产线）下拉数据：根据工序编码获取子产线列表
 * @returns 子产线列表（subLineCode 子产线编码、subLineName 子产线名称）
 * @since 2026-09-03
 */
function loadLineOptions() {
  if (!props.processCode) {
    lineOptions.value = [];
    return;
  }
  return searchSubLineByProcessCode(props.processCode).then((res: any) => {
    const list = res ?? [];
    lineOptions.value = list.map((item: any) => ({
      label: `${item.subLineCode}(${item.subLineName})`,
      value: item.subLineCode,
      id: item.id,
    }));
  });
}
function lineCodeChange(_value: any, item: any) {
  selectedId.value = item?.id ?? '';
  // 清除产线时同时清空已选工单，并刷新材料清单
  if (!item) {
    form.workSheetCode = '';
    materialGridApi.reload();
  }
  saveFormSelection();
}

const workSheetDrawerRef = ref<any>();

/**
 * 打开工单选择抽屉
 * 未选择产线时给出提示
 * @since 2026-09-03
 */
function handleSelectWorkSheet() {
  if (!selectedId.value) {
    message.warning($t('packagingOperation.plsSelectLine'));
    return;
  }
  workSheetDrawerRef.value?.open(selectedId.value);
}

// 用户选择抽屉实例
const userDrawerRef = ref<any>();

// 当前选中的用户：工号用于提交，用户名仅用于页面展示
const selectedOperator = ref<null | SysUserItem>(null);

/**
 * 计算操作员展示文本：用户名(工号)，用户名缺失时仅展示工号
 * @returns 操作员展示文本
 * @throws 不主动抛出异常
 * @since 2026-12-03 14:04:47
 */
const operatorDisplay = computed(() => {
  const user = selectedOperator.value;
  if (!user?.workNumber) {
    return '';
  }
  return user.userName
    ? `${user.userName}(${user.workNumber})`
    : user.workNumber;
});

/**
 * 打开用户选择抽屉
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 13:58:25
 */
function handleSelectOperator() {
  userDrawerRef.value?.open();
}

/**
 * 选中用户后保存用户数据：提交仅使用工号，展示使用用户名(工号)
 * @param rows 选中的用户行数据
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 14:04:47
 */
function handleOperatorSelected(rows: any[]) {
  selectedOperator.value = rows?.[0] ?? null;
}

/**
 * 选中工单后回填工单号，并调用接口查询工单详情
 * @param row 工单行数据
 * @returns 工单详情接口返回的 Promise
 * @since 2026-09-03
 */
function handleWorkSheetSelected(row: any) {
  // 切换工单后状态由行数据的 delayStatus 决定，避免沿用上一张工单的状态
  form.workSheetCode = row?.workSheetCode ?? '';
  // 工单状态：优先取列表行（delayStatus），供状态指示灯判断生产中
  form.delayStatus = row?.delayStatus;
  saveFormSelection();
  if (!form.workSheetCode) {
    return;
  }
  return loadWorkSheetDetail();
}

/**
 * 查询工单详情并回填表单：产品信息、备注、测量条数与指标数，并刷新材料清单与推车列表
 * @returns {Promise<void>} 无实际返回值，完成后表单与列表已刷新
 * @throws 不主动抛出异常，接口失败由调用方处理
 * @since 2026-10-12 00:00:00
 */
function loadWorkSheetDetail() {
  if (!form.workSheetCode) {
    return Promise.resolve();
  }
  return queryWorkSheetInfo(form.workSheetCode).then((res: any) => {
    const info = res ?? {};
    // 详情返回状态字段时以接口为准
    if (info.delayStatus !== undefined) {
      form.delayStatus = info.delayStatus;
    }
    // 产品信息：界面以 productName(productCode) 文本展示
    form.productCode = info.productCode;
    form.productName = info.productName;
    // 工单备注：界面以文本展示
    form.workOrderRemark = info.remark ?? '';
    // 操作员信息：接口返回的工号(workNumber)与人名(perName)回填，供操作员展示与提交使用
    if (info.workNumber) {
      selectedOperator.value = {
        ...selectedOperator.value,
        workNumber: info.workNumber,
        userName: info.perName,
      };
    }
    // 测量总条数：右下角数量展示
    form.measureCount = info.measureCount ?? 0;
    // 指标赋值：测量总条数、生产数量、推车数量
    metrics.instructionQty = formatThousands(info.planNumber);
    metrics.productionQty = formatThousands(info.finishNumber);
    metrics.cartQty = formatThousands(info.cartCount);
    // 刷新投入材料清单与推车列表
    materialGridApi.reload();
    gridApi.reload();
  });
}

const form = reactive<any>({
  lineCode: undefined,
  workSheetCode: '',
  productCode: undefined,
  productName: '',
  workOrderRemark: '',
  /** 工单状态： delayStatus 为 2 表示生产中 */
  delayStatus: undefined,
});

// region 表单状态持久化（离开后再次进入时恢复）
const packagingOperationStore = usePackagingOperationStore();

/**
 * 取当前工作站的状态存储 key：优先工作站编码，缺失时回退工序编码
 * @returns {string} 存储 key
 * @throws 不主动抛出异常
 * @since 2026-12-03 17:30:00
 */
function getStationKey() {
  return props.workstationCode || props.processCode || 'default';
}

/**
 * 保存产线与工单号，供离开页面后再次进入时恢复
 * @returns {void} 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 17:30:00
 */
function saveFormSelection() {
  packagingOperationStore.setSelection(getStationKey(), {
    lineCode: form.lineCode,
    workSheetCode: form.workSheetCode,
  });
}

/** 是否已恢复过上次选择：恢复只需在首次加载后执行一次 */
let formRestored = false;

/**
 * 恢复上次保存的产线与工单号，并在有工单号时重新查询工单详情
 * @returns {Promise<void> | void} 有工单号时返回查询 Promise，否则无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 17:30:00
 */
function restoreFormSelection() {
  if (formRestored) {
    return;
  }
  formRestored = true;
  const saved = packagingOperationStore.getSelection(getStationKey());
  if (!saved) {
    return;
  }
  if (saved.lineCode !== undefined) {
    form.lineCode = saved.lineCode;
    const line = lineOptions.value.find(
      (item: any) => item.value === saved.lineCode,
    );
    selectedId.value = line?.id ?? '';
  }
  if (!saved.workSheetCode) {
    return;
  }
  form.workSheetCode = saved.workSheetCode;
  return loadWorkSheetDetail();
}
// endregion

/** 工单状态码 delayStatus：1 未生产、2 生产中、3 生产完成、4 工单关闭 */
const WORK_SHEET_STATUS = {
  /** 未生产（初始状态） */
  NOT_STARTED: '1',
  /** 生产中 */
  PRODUCING: '2',
  /** 生产完成 */
  FINISHED: '3',
  /** 工单关闭 */
  CLOSED: '4',
};

/**
 * 判断当前工单是否处于指定状态（delayStatus 兼容数字与字符串）。
 * @param {string} status - 目标状态码（见 WORK_SHEET_STATUS）。
 * @returns {boolean} 状态一致返回 true，否则 false。
 * @throws 不主动抛出异常。
 * @since 2026-10-12 00:00:00
 */
function isWorkSheetStatus(status: string) {
  return String(form.delayStatus) === status;
}

/**
 * 取工单状态指示灯颜色类：delayStatus 为 2（生产中）显示绿色实心圆，其余灰色。
 * @returns {string} 圆点背景色类名（bg-green-500 / bg-gray-400）。
 * @throws 不主动抛出异常。
 * @since 2026-10-12 00:00:00
 */
function getStateDotClass() {
  return isWorkSheetStatus(WORK_SHEET_STATUS.PRODUCING)
    ? 'bg-green-500'
    : 'bg-gray-400';
}

/** 推车状态码：1 等待、2 生产 */
const CART_STATE = {
  /** 等待 */
  WAITING: 1,
  /** 生产 */
  PRODUCING: 2,
};

/**
 * 格式化推车状态：1 显示等待，2 显示生产
 * @param state 推车状态码
 * @returns 状态文本，未知状态返回空字符串
 * @throws 不主动抛出异常
 * @since 2026-12-03 14:09:30
 */
function formatCartState(state: any) {
  const value = Number(state);
  if (value === CART_STATE.WAITING) {
    return $t('packagingOperation.statusWaiting');
  }
  if (value === CART_STATE.PRODUCING) {
    return $t('packagingOperation.statusProducing');
  }
  return '';
}
// endregion

// region 1.1 指标数（标题在上、数字在下）
const metrics = reactive<any>({
  instructionQty: 0,
  productionQty: 0,
  cartQty: 0,
});

const metricItems = [
  { key: 'instructionQty', title: $t('packagingOperation.instructionQty') },
  { key: 'productionQty', title: $t('packagingOperation.productionQty') },
  { key: 'cartQty', title: $t('packagingOperation.cartQty') },
];
// endregion

// region 1.2 右侧：投入材料（表格）+ 零点/重量控制
/**
 * 显示材料查询异常提示
 * @param alarmMsg 接口返回的异常内容
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-03 15:42:30
 */
function showFeedAlarm(alarmMsg?: string) {
  Modal.confirm({
    content: alarmMsg,
    okText: $t('common.confirm'),
    title: $t('common.prompt'),
  });
}

/**
 * 加载投入材料表格数据：按当前工单号查询已投入标签记录
 * 工单号为空时返回空列表；errorFlag 为 1 时仅弹窗提示，不影响表格加载
 * @returns 已投入标签列表（lotId 标签LOTID、materialCode 料号、materialName 物料名称、feedNumber 加载数量、nowNumber 剩余数量、unit 单位、feedEquipCode 投入设备号、feedEquipName 投入设备名称）
 * @since 2026-12-03 15:42:30
 */
function queryMaterialList() {
  if (!form.workSheetCode) {
    return Promise.resolve({ items: [], total: 0 });
  }
  return listFeedBySheet({ workSheetCode: form.workSheetCode }).then(
    (res: any) => {
      let list: any[] = [];
      if (Array.isArray(res)) {
        list = res;
      } else if (Array.isArray(res?.result)) {
        list = res.result;
      }
      if (Number(res?.errorFlag) === 1) {
        showFeedAlarm(res?.alarmMsg);
      }
      return { items: list, total: list.length };
    },
  );
}

const materialGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    {
      field: 'lotId',
      title: $t('packagingOperation.colFeedLotId'),
      minWidth: 180,
    },
    {
      field: 'materialName',
      title: $t('packagingOperation.materialProductName'),
      minWidth: 160,
      align: 'left',
      headerAlign: 'center',
    },
    {
      field: 'nowNumber',
      title: $t('packagingOperation.colRemainNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'unit',
      title: $t('packagingOperation.colUnit'),
      minWidth: 80,
    },
    {
      field: 'materialCode',
      title: $t('packagingOperation.materialProductCode'),
      minWidth: 160,
    },
    {
      field: 'feedNumber',
      title: $t('packagingOperation.colLoadNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'feedEquipCode',
      title: $t('packagingOperation.colFeedEquipCode'),
      minWidth: 140,
    },
    {
      field: 'feedEquipName',
      title: $t('packagingOperation.colFeedEquipName'),
      minWidth: 140,
    },
  ],
  height: 250,
  proxyConfig: {
    ajax: {
      query: queryMaterialList,
    },
  },
  pagerConfig: {
    enabled: false,
  },
  stripe: true,
};

const [MaterialGrid, materialGridApi] = useVbenVxeGrid({
  gridOptions: materialGridOptions,
});

const zeroOn = ref<boolean>(false);
const weight = ref<number | undefined>(undefined);

function handleZeroChange(val: any) {
  message.success(
    val ? $t('packagingOperation.zeroOn') : $t('packagingOperation.zeroOff'),
  );
}
// endregion

// region 2. 推车列表表格（查询条件 + 工具栏操作 + 多选）
const queryParams = reactive<any>({
  cartCode: '',
  qty: undefined,
});

/**
 * 加载推车（大车批次绑定记录）列表：按当前工单号查询
 * 工单号为空时返回空列表；该接口无分页，返回全部绑定记录
 * @returns 推车列表（cartCode 大车编号、cartBindWorkSheetTime 大车投入工单时间、state 状态：1 wait 待机、2 proc 生产）
 * @since 2026-09-03
 */
function queryCartList() {
  if (!form.workSheetCode) {
    return Promise.resolve({ items: [], total: 0 });
  }
  return getLoadingLotList(form.workSheetCode).then((res: any) => {
    const list = Array.isArray(res) ? res : [];
    return { items: list, total: list.length };
  });
}

const gridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'checkbox', width: 50, title: '' },
    {
      field: 'cartCode',
      title: $t('packagingOperation.colCartCode'),
      minWidth: 120,
    },
    // {
    //   field: 'workSheetCode',
    //   title: $t('packagingOperation.colWorkOrder'),
    //   minWidth: 180,
    // },
    // {
    //   field: 'cartType',
    //   title: $t('packagingOperation.colCartType'),
    //   minWidth: 100,
    // },
    // {
    //   field: 'catTypeName',
    //   title: $t('packagingOperation.colCartTypeName'),
    //   minWidth: 140,
    // },
    // {
    //   field: 'lineCode',
    //   title: $t('packagingOperation.colLineCode'),
    //   minWidth: 120,
    // },
    // {
    //   field: 'lineName',
    //   title: $t('packagingOperation.colLineName'),
    //   minWidth: 140,
    // },
    // {
    //   field: 'productCode',
    //   title: $t('packagingOperation.colProductCode'),
    //   minWidth: 140,
    // },
    // {
    //   field: 'productName',
    //   title: $t('packagingOperation.colProductName'),
    //   minWidth: 160,
    // },
    {
      field: 'quantity',
      title: $t('packagingOperation.colQty'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'unit',
      title: $t('packagingOperation.colUnit'),
      minWidth: 80,
    },
    {
      field: 'lotId',
      title: $t('packagingOperation.colLotId'),
      minWidth: 200,
    },
    {
      field: 'lotBindCartTime',
      title: $t('packagingOperation.colLotBindTime'),
      minWidth: 180,
    },
    {
      field: 'cartBindWorkSheetTime',
      title: $t('packagingOperation.colLoadTime'),
      minWidth: 180,
    },
    {
      field: 'state',
      title: $t('packagingOperation.colStatus'),
      minWidth: 120,
      slots: { default: 'cartState' },
    },
  ],
  height: 300,
  proxyConfig: {
    ajax: {
      query: queryCartList,
    },
  },
  checkboxConfig: {
    trigger: 'row',
  },
  stripe: true,
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const [Grid, gridApi] = useVbenVxeGrid({ gridOptions });

function getSelectedRows(): any[] {
  return gridApi.grid.getCheckboxRecords();
}

/**
 * 大车投入：推车编码有值时调用 cartInput 接口，成功后刷新工单详情（连带刷新推车列表）
 * 操作人编号取工单信息区的操作工输入值，允许为空
 * @returns {void} 无返回值
 * @throws 接口失败时由请求层提示错误信息
 * @since 2026-11-20 00:00:00
 */
function handleCartInput() {
  // 推车编码必填
  if (!queryParams.cartCode) {
    message.warning($t('packagingOperation.cartCodeRequired'));
    return;
  }
  cartInput({
    cartCode: queryParams.cartCode,
    // 操作人编号可以为空，仅提交工号
    operatorCode: selectedOperator.value?.workNumber ?? '',
    workSheetCode: form.workSheetCode,
  }).then(() => {
    message.success($t('packagingOperation.cartInputSuccess'));
    // 操作完成后重新获取工单详情（详情刷新会连带刷新推车与材料列表）
    loadWorkSheetDetail();
  });
}

function handleCartDelete() {
  const rows = getSelectedRows();
  if (rows.length === 0) {
    message.warning($t('packagingOperation.plsSelectRow'));
    return;
  }
  const workSheetCode = form.workSheetCode;
  return Promise.all(
    rows.map((row: any) =>
      cancelCartInput({ cartCode: row.cartCode, workSheetCode }),
    ),
  ).then(() => {
    message.success($t('packagingOperation.cartDeleteSuccess'));
    // 操作完成后重新获取工单详情（详情刷新会连带刷新推车与材料列表）
    return loadWorkSheetDetail();
  });
}

/** 标签发行打印模板编号 */
const LABEL_PRINT_TEMPLATE_CODE = '1003';

/**
 * 打印选中的周转箱标签：按大车投入记录ID查询打印内容后套用模板打印
 * @param rows 选中的周转箱行数据
 * @returns 无返回值
 * @throws 不主动抛出异常，模板解析失败时仅在控制台输出
 * @since 2026-12-03 16:20:00
 */
function printCartLabel(rows: any[]) {
  const packingRecordIds = rows
    .map((row: any) => row.packingRecordId ?? row.id)
    .map(Number)
    .filter((id: number) => Number.isFinite(id) && id > 0);
  if (packingRecordIds.length === 0) {
    return;
  }
  return getPrintContent(packingRecordIds.join(',')).then(
    (printContents: any[]) => {
      const records = printContents.filter(Boolean);
      if (records.length === 0) {
        return;
      }
      return queryPrintTemplateDetails(LABEL_PRINT_TEMPLATE_CODE).then(
        (templateRes: any) => {
          try {
            const printData =
              templateRes?.printData ?? templateRes?.data?.printData;
            const template = JSON.parse(printData);
            const hiprintTemplate = new hiprint.PrintTemplate({ template });
            hiprintTemplate.print(records, { leftOffset: -1, topOffset: -1 });
          } catch {
            console.error('模板解析失败');
          }
        },
      );
    },
  );
}

function handleLabelIssue() {
  const rows = getSelectedRows();
  if (rows.length === 0) {
    message.warning($t('packagingOperation.plsSelectRow'));
    return;
  }
  message.success($t('packagingOperation.labelIssueSuccess'));
  printCartLabel(rows);
  // 操作完成后重新获取工单详情
  loadWorkSheetDetail();
}

function handlePerformanceCancel() {
  const rows = getSelectedRows();
  if (rows.length === 0) {
    message.warning($t('packagingOperation.plsSelectRow'));
    return;
  }
  return Promise.all(
    rows.map((row: any) =>
      cancelPerformance({ cartCode: row.cartCode, lotId: row.lotId }),
    ),
  ).then(() => {
    message.success($t('packagingOperation.performanceCancelSuccess'));
    // 操作完成后重新获取工单详情
    return loadWorkSheetDetail();
  });
}

function handlePerformanceRegister() {
  // 1. 校验工具栏表单录入的推车代码与数量
  const cartCode = queryParams.cartCode.trim();
  const quantity = queryParams.qty;
  if (!cartCode) {
    message.warning($t('packagingOperation.plsInputCartCode'));
    return;
  }
  if (quantity === undefined || quantity === null || quantity <= 0) {
    message.warning($t('packagingOperation.plsInputQty'));
    return;
  }
  // 2. 调用大车业绩注册接口
  return registerPerformance({
    cartCode,
    quantity,
    workSheetCode: form.workSheetCode,
  }).then(() => {
    message.success($t('packagingOperation.performanceRegisterSuccess'));
    // 3. 注册成功后清空输入框并重新获取工单详情
    queryParams.cartCode = '';
    queryParams.qty = undefined;
    return loadWorkSheetDetail();
  });
}
// endregion

// region 3. 底部：连接设置（预留）/ 按钮：材料装载 / 开始 / 结束
const connectModalVisible = ref(false);
const selectedPrinter = ref<string | undefined>(undefined);

function handleConnectOk() {
  connectModalVisible.value = false;
}

function handleConnectCancel() {
  connectModalVisible.value = false;
}

const materialDrawerRef = ref<any>();

function handleMaterialLoad() {
  materialDrawerRef.value?.open({
    lineId: selectedId.value,
    workSheetCode: form.workSheetCode,
    subLineCode: form.lineCode,
    processCode: props.processCode,
  });
}

/**
 * 材料加载抽屉关闭：重新加载投入材料表格数据。
 * @returns {void} 无返回值。
 * @since 2026-11-12 00:00:00
 */
function handleMaterialDrawerClose() {
  materialGridApi.reload();
}

/** 测量记录抽屉是否可见（点击指标数打开） */
const measureDrawerVisible = ref(false);

/**
 * 打开测量记录抽屉：展示当前选中子产线的重量测量记录
 * @returns 无返回值
 * @since 2026-09-04
 */
function openMeasureDrawer() {
  measureDrawerVisible.value = true;
}

function handleStart() {
  // 按工单状态 delayStatus 判断：生产中不允许重复开始
  if (isWorkSheetStatus(WORK_SHEET_STATUS.PRODUCING)) {
    message.warning($t('packagingOperation.alreadyRunning'));
    return;
  }
  // 生产完成 / 工单关闭的工单不允许再开始
  if (isWorkSheetStatus(WORK_SHEET_STATUS.FINISHED)) {
    message.warning($t('packagingOperation.workSheetFinished'));
    return;
  }
  if (isWorkSheetStatus(WORK_SHEET_STATUS.CLOSED)) {
    message.warning($t('packagingOperation.workSheetClosed'));
    return;
  }
  // 调用工单开始接口
  return startOrEndWork({
    operator: selectedOperator.value?.workNumber ?? '',
    workSheetCode: form.workSheetCode,
    status: 1,
  }).then(() => {
    message.success($t('packagingOperation.startSuccess'));
    // 开始成功后重新查询工单详情，刷新表单与列表数据（含最新 delayStatus）
    return loadWorkSheetDetail();
  });
}

function handleEnd() {
  // 按工单状态 delayStatus 判断：非生产中（未生产/已完成/已关闭）不允许结束
  if (!isWorkSheetStatus(WORK_SHEET_STATUS.PRODUCING)) {
    message.warning($t('packagingOperation.notStarted'));
    return;
  }
  // 调用工单结束接口
  return startOrEndWork({
    operator: selectedOperator.value?.workNumber ?? '',
    workSheetCode: form.workSheetCode,
    status: 2,
  }).then(() => {
    message.success($t('packagingOperation.endSuccess'));
    // 结束成功后重新查询工单详情，刷新表单与列表数据（含最新 delayStatus）
    return loadWorkSheetDetail();
  });
}
// endregion

onMounted(() => {
  Promise.resolve(loadLineOptions()).then(() => restoreFormSelection());
});
</script>

<template>
  <div class="flex flex-col gap-4">
    <!-- 1. 上方左右两栏 -->
    <Row :gutter="16">
      <!-- 1.1 左侧：工单信息 + 指标 -->
      <Col :xs="24" :lg="12">
        <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
          <div class="mb-1 font-bold">
            {{ $t('packagingOperation.formTitle') }}
          </div>
          <Form
            :label-col="{ span: 6 }"
            :wrapper-col="{ span: 18 }"
            :model="form"
          >
            <Form.Item :label="$t('packagingOperation.line')" class="mb-2!">
              <Select
                v-model:value="form.lineCode"
                :options="lineOptions"
                :placeholder="$t('packagingOperation.linePlaceholder')"
                @change="lineCodeChange"
                allow-clear
              />
            </Form.Item>
            <Form.Item
              :label="$t('packagingOperation.workOrder')"
              class="mb-2!"
            >
              <div class="flex w-full gap-2">
                <Input
                  v-model:value="form.workSheetCode"
                  :placeholder="$t('packagingOperation.workOrderPlaceholder')"
                  disabled
                  class="min-w-0 flex-1"
                />
                <Button @click="handleSelectWorkSheet">
                  {{ $t('packagingOperation.select') }}
                </Button>
                <!-- 工单状态指示灯：delayStatus === 2 绿色（生产中），其余灰色 -->
                <span
                  class="size-3 shrink-0 self-center rounded-full"
                  :class="getStateDotClass()"
                ></span>
              </div>
            </Form.Item>
            <Form.Item :label="$t('packagingOperation.product')" class="mb-2!">
              <div class="ipc-fs-sm leading-8">
                {{
                  form.productCode
                    ? `${form.productName ?? ''}(${form.productCode})`
                    : '-'
                }}
              </div>
            </Form.Item>
            <Form.Item :label="$t('packagingOperation.operator')" class="mb-2!">
              <div class="flex w-full gap-2">
                <span class="min-w-0 flex-1 self-center ipc-fs-sm leading-8">
                  {{
                    operatorDisplay || $t('packagingOperation.operatorPending')
                  }}
                </span>
                <Button @click="handleSelectOperator">
                  {{ $t('packagingOperation.select') }}
                </Button>
              </div>
            </Form.Item>
            <Form.Item
              :label="$t('packagingOperation.workOrderRemark')"
              class="mb-2!"
            >
              <div class="ipc-fs-sm leading-8">
                {{ form.workOrderRemark || '-' }}
              </div>
            </Form.Item>
          </Form>

          <!-- 指标数：标题在上、数字在下 -->
          <div class="mt-1 rounded-md border border-border bg-muted/40 p-3">
            <Row :gutter="12">
              <Col
                v-for="item in metricItems"
                :key="item.key"
                :xs="8"
                class="mb-2"
              >
                <div
                  class="flex h-full flex-col items-center justify-center rounded-md border border-border bg-card py-3"
                >
                  <div class="ipc-fs-sm text-muted-foreground">
                    {{ item.title }}
                  </div>
                  <div class="mt-1 ipc-fs-2xl font-bold text-primary">
                    {{ metrics[item.key] }}
                  </div>
                </div>
              </Col>
            </Row>
          </div>
        </div>
      </Col>

      <!-- 1.2 右侧：投入材料 + 零点/重量控制 -->
      <Col :xs="24" :lg="12">
        <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
          <div class="mb-1 font-bold">
            {{ $t('packagingOperation.materialTitle') }}
          </div>
          <MaterialGrid />

          <div class="mt-2 flex flex-col gap-2">
            <!-- 重量 / 数量：单独一行 -->
            <div class="flex items-center gap-2">
              <div>
                <!-- 零点开关：单独一行 -->
                <div class="flex items-center">
                  <span class="ipc-fs-sm text-muted-foreground mr-4!">
                    {{ $t('packagingOperation.zeroSwitch') }}
                  </span>
                  <Switch :checked="zeroOn" @change="handleZeroChange" />
                </div>
                <span class="shrink-0 ipc-fs-sm text-muted-foreground">
                  {{ $t('packagingOperation.weight') }}
                </span>
              </div>
              <div class="min-w-0 flex-1 text-right">
                <span class="ipc-fs-4xl font-semibold text-primary">
                  {{ weight ?? 0 }}
                </span>
                <span class="ml-1 ipc-fs-sm text-muted-foreground">G</span>
              </div>
              <div class="w-24 shrink-0 text-right">
                <span
                  class="inline-block cursor-pointer select-none ipc-fs-4xl font-semibold text-primary transition-opacity hover:opacity-75"
                  @click="openMeasureDrawer"
                >
                  {{ form.measureCount ?? 0 }}
                </span>
              </div>
            </div>
          </div>
        </div>
      </Col>
    </Row>

    <!-- 2. 周转箱列表表格 -->
    <div class="rounded-lg border border-border bg-card p-2 shadow-sm">
      <div class="mb-1 font-bold">
        {{ $t('packagingOperation.tableTitle') }}
      </div>

      <Grid>
        <template #toolbar-actions>
          <Form :model="queryParams" class="flex flex-wrap items-center gap-2">
            <Form.Item :label="$t('packagingOperation.cartCode')" class="mb-0!">
              <Input
                v-model:value="queryParams.cartCode"
                :placeholder="$t('packagingOperation.cartCodePlaceholder')"
                allow-clear
                class="w-40"
              />
            </Form.Item>
            <Form.Item :label="$t('packagingOperation.qty')" class="mb-0!">
              <InputNumber
                v-model:value="queryParams.qty"
                :placeholder="$t('packagingOperation.qtyPlaceholder')"
                :min="0"
                class="w-32"
              />
            </Form.Item>
          </Form>
        </template>
        <template #toolbar-tools>
          <Button class="mr-2" @click="handleCartInput">
            {{ $t('packagingOperation.cartInput') }}
          </Button>
          <Button class="mr-2" @click="handleCartDelete">
            {{ $t('packagingOperation.cartDelete') }}
          </Button>
          <Button class="mr-2" @click="handleLabelIssue">
            {{ $t('packagingOperation.labelIssue') }}
          </Button>
          <Button class="mr-2" @click="handlePerformanceCancel">
            {{ $t('packagingOperation.performanceCancel') }}
          </Button>
          <Button
            type="primary"
            @click="handlePerformanceRegister"
            :disabled="Number(form.delayStatus) !== 2"
          >
            {{ $t('packagingOperation.performanceRegister') }}
          </Button>
        </template>
        <template #cartState="{ row }">
          {{ formatCartState(row?.state) }}
        </template>
      </Grid>
    </div>

    <!-- 3. 底部：左连接设置（预留）/ 右按钮 -->
    <Row :gutter="16">
      <Col :xs="24" :lg="12">
        <!-- <Button @click="openConnectModal">
          {{ $t('packagingOperation.connectTitle') }}
        </Button> -->
      </Col>
      <Col
        :xs="24"
        :lg="12"
        class="flex items-end justify-end gap-2 text-right"
      >
        <Button @click="handleMaterialLoad" class="mr-2">
          {{ $t('packagingOperation.materialLoad') }}
        </Button>
        <Button
          type="primary"
          :disabled="!isWorkSheetStatus(WORK_SHEET_STATUS.NOT_STARTED)"
          class="mr-2"
          @click="handleStart"
        >
          {{ $t('packagingOperation.start') }}
        </Button>
        <Button
          type="primary"
          danger
          :disabled="!isWorkSheetStatus(WORK_SHEET_STATUS.PRODUCING)"
          class="mr-2"
          @click="handleEnd"
        >
          {{ $t('packagingOperation.end') }}
        </Button>
      </Col>
    </Row>

    <!-- 连接设置模态框（打印机选择，功能预留） -->
    <Modal
      v-model:open="connectModalVisible"
      :title="$t('packagingOperation.connectTitle')"
      @ok="handleConnectOk"
      @cancel="handleConnectCancel"
    >
      <div class="ipc-fs-xs text-muted-foreground mb-3">
        {{ $t('packagingOperation.connectDesc') }}
      </div>
      <Form layout="vertical">
        <Form.Item :label="$t('packagingOperation.printer')">
          <Select
            v-model:value="selectedPrinter"
            :placeholder="$t('packagingOperation.printerPlaceholder')"
            allow-clear
          />
        </Form.Item>
      </Form>
    </Modal>

    <!-- 测量记录抽屉：点击指标数弹出，内嵌重量测量列表并初始选中当前子产线 -->
    <Drawer
      v-model:open="measureDrawerVisible"
      :title="$t('packagingOperation.measureRecordTitle')"
      :body-style="{ padding: 0 }"
      height="100%"
      destroy-on-close
      placement="top"
      :push="false"
    >
      <WeightMeasureList
        :function-id="props.functionId"
        :workstation-code="props.workstationCode"
        :process-code="props.processCode"
        :line-code="form.lineCode"
        v-if="measureDrawerVisible"
      />
    </Drawer>

    <!-- 材料加载抽屉（公共组件）：关闭后刷新投入材料表格 -->
    <MaterialLoadingDrawer
      ref="materialDrawerRef"
      @close="handleMaterialDrawerClose"
    />

    <!-- 工单选择抽屉 -->
    <WorkSheetSelectDrawer
      ref="workSheetDrawerRef"
      @select="handleWorkSheetSelected"
    />

    <!-- 用户选择抽屉 -->
    <UserSelectDrawer ref="userDrawerRef" @select="handleOperatorSelected" />
  </div>
</template>
