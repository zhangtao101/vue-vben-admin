<script setup lang="ts">
/**
 * [INPUT]: 依赖 vxe-table 适配器（VxeGridProps/useVbenVxeGrid）、#/api 的 searchWorkSheetList/getProductionBomList/checkTagCode/queryScadaEquipLedgerByCode/listFeedBySheet/loadMaterial/unloadMaterial 接口，以及 EquipmentSelectDrawer 设备选择抽屉。
 * [OUTPUT]: 对外提供 MaterialLoadingDrawer 材料加载抽屉组件（defineExpose({ open })），支持材料装载与换算卸载。
 * [POS]: 属于包装材料模块的材料加载业务组件，自上而下依次为：工单查询区 → 工单列表 → BOM 列表 + 加载列表。
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-04 12:34:21
 */
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { EquipSelectItem } from '#/api';

import { computed, reactive, ref } from 'vue';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Col,
  Descriptions,
  DescriptionsItem,
  Drawer,
  Form,
  FormItem,
  Input,
  InputNumber,
  message,
  Modal,
  RangePicker,
  Row,
  Select,
  Space,
} from 'ant-design-vue';
import dayjs from 'dayjs';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  checkTagCode,
  getProductionBomList,
  listFeedBySheet,
  loadMaterial,
  queryScadaEquipLedgerByCode,
  searchSubLineByProcessCode,
  searchWorkSheetList,
  unloadMaterial,
} from '#/api';
import { $t } from '#/locales';
import { formatThousands } from '#/util';
import EquipmentSelectDrawer from '#/util/component/drawers/EquipmentSelectDrawer.vue';

defineOptions({
  name: 'MaterialLoadingDrawer',
});

// Emits：抽屉关闭后通知父组件刷新数据
const emit = defineEmits<{
  close: [];
}>();

// ========== 抽屉控制（defineExpose({ open }) 模式） ==========
const show = ref(false);
/** 子产线 ID：open(lineId) 传入，作为工单查询固定条件 */
const lineIdRef = ref<number>();

/**
 * 获取工单计划日期默认范围：当前日期至三个月后
 * @returns {[string, string]} [开始日期, 结束日期]，格式 YYYY-MM-DD
 * @since 2026-12-01
 */
function getDefaultPlanDateRange(): [string, string] {
  return [
    dayjs().format('YYYY-MM-DD'),
    dayjs().add(3, 'month').format('YYYY-MM-DD'),
  ];
}

// ========== 工单查询条件（上方查询区域） ==========
const query = reactive({
  planDateRange: getDefaultPlanDateRange(),
  workSheetCode: '',
});

// ========== 当前选中（联动核心） ==========
/** 当前选中的工单行 */
const currentWorkSheet = ref<any>(null);

// ========== 右栏加载表单（子产线代码 / 设备代码 / 标签ID） ==========
const feedQuery = reactive<any>({
  subLineCode: '',
  deviceCode: '',
  tagId: '',
});

/** 设备选择抽屉 ref 与已选设备（恢复选中用） */
const equipmentDrawerRef = ref();
const selectedEquipments = ref<EquipSelectItem[]>([]);

/**
 * 打开设备选择抽屉，并传入已选设备用于恢复选中状态（单选模式）
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleOpenEquipmentSelect() {
  // 打开设备抽屉时带上当前子产线代码，用于过滤设备列表
  equipmentDrawerRef.value?.open(
    selectedEquipments.value,
    true,
    undefined,
    feedQuery.subLineCode,
  );
}

/**
 * 设备选择回调：保存已选设备并回填设备代码
 * @param rows 设备选择抽屉返回的已选设备列表
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleEquipmentSelect(rows: EquipSelectItem[]) {
  selectedEquipments.value = rows || [];
  feedQuery.deviceCode = rows?.[0]?.equipmentCode ?? '';
}

/**
 * 设备编码回车查询：按输入编码查询设备台账，并回填已选设备
 * @returns 无返回值，查询失败由请求层统一提示，无查询结果时弹出提示
 * @since 2026-12-01
 */
function handleDeviceCodeEnter() {
  const code = feedQuery.deviceCode?.trim();
  if (!code) {
    return;
  }
  queryScadaEquipLedgerByCode(code).then((res: any) => {
    if (!res?.equipmentCode) {
      selectedEquipments.value = [];
      message.warning($t('materialLoadingDrawer.deviceNotFound'));
      return;
    }
    selectedEquipments.value = [
      {
        equipmentCode: res.equipmentCode,
        equipmentName: res.equipmentName,
        location: res.location,
        model: res.model,
        useDepartmentName: res.useDepartmentName,
      },
    ];
    feedQuery.deviceCode = res.equipmentCode ?? code;
  });
}

// ========== 子产线下拉（右栏加载表单） ==========
/** 工序编码：open(processCode) 传入，用于加载子产线下拉选项 */
const processCodeRef = ref('');
/** 子产线下拉选项（label 子产线编码(名称)、value 子产线编码、id 子产线ID） */
const subLineOptions = ref<Array<{ id: any; label: string; value: string }>>(
  [],
);

/**
 * 加载子产线下拉数据：根据工序编码获取子产线列表
 * @returns 无返回值
 * @since 2026-09-03
 */
function loadSubLineOptions() {
  if (!processCodeRef.value) {
    subLineOptions.value = [];
    return;
  }
  return searchSubLineByProcessCode(processCodeRef.value).then((res: any) => {
    const list = res ?? [];
    subLineOptions.value = list.map((item: any) => ({
      label: `${item.subLineCode}(${item.subLineName})`,
      value: item.subLineCode,
      id: item.id,
    }));
  });
}

// ========== ① 工单列表表格（中部，单选） ==========
const workSheetGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      field: 'workSheetCode',
      title: $t('workSheetSelect.colWorkSheetCode'),
      minWidth: 170,
    },
    {
      field: 'productName',
      title: $t('workSheetSelect.colProductName'),
      minWidth: 180,
    },
    {
      field: 'productCode',
      title: $t('workSheetSelect.colProductCode'),
      minWidth: 100,
    },
    {
      field: 'planDateStart',
      title: $t('workSheetSelect.colPlanDateStart'),
      minWidth: 110,
    },
    {
      field: 'planDateStop',
      title: $t('workSheetSelect.colPlanDateStop'),
      minWidth: 110,
    },
    {
      field: 'workSheetPlanNumber',
      title: $t('workSheetSelect.colPlanNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'workSheetFinishNumber',
      title: $t('workSheetSelect.colFinishNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
  ],
  height: 120,
  proxyConfig: {
    ajax: {
      query: queryWorkSheetList,
    },
  },
  radioConfig: {
    highlight: true,
    trigger: 'row',
  },
  pagerConfig: {
    enabled: false,
  },
  rowConfig: { keyField: 'workSheetCode' },
  showOverflow: 'tooltip',
  stripe: true,
};

const [WorkSheetGrid, workSheetGridApi] = useVbenVxeGrid({
  gridOptions: workSheetGridOptions,
});

/**
 * 工单表格单选变化事件：切换当前工单并联动刷新 BOM 与加载列表
 * @param row 新选中的工单行
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleWorkSheetChange(row: any) {
  const workSheetCode = row?.workSheetCode;
  if (!workSheetCode) {
    return;
  }
  // 幂等：自动选中与单选事件可能重复触发，同一工单直接返回
  if (currentWorkSheet.value?.workSheetCode === workSheetCode) {
    return;
  }
  currentWorkSheet.value = row;
  // 切换工单时加载该工单已投入的材料记录
  loadFeedRows();
  bomGridApi.reload();
}

const workSheetGridEvents: any = {
  radioChange: ({ row }: any) => {
    handleWorkSheetChange(row);
  },
};

/**
 * 查询工单列表：lineId 固定为传入的子产线 ID，isAsc 固定 -1（倒序），不分页时每页数量固定 9999
 * @returns 工单列表（items 工单数组、total 总数）
 * @since 2026-09-03
 */
function queryWorkSheetList() {
  const params: any = {
    isAsc: -1,
    pageNum: 1,
    pageSize: 9999,
  };
  if (lineIdRef.value) {
    params.lineId = lineIdRef.value;
  }
  if (query.planDateRange && query.planDateRange.length === 2) {
    params.planDateStart = query.planDateRange[0];
    params.planDateEnd = query.planDateRange[1];
  }
  if (query.workSheetCode) {
    params.workSheetCode = query.workSheetCode;
  }
  return searchWorkSheetList(params).then((res: any) => {
    const list = res?.results ?? [];
    // 列表有数据且当前选中不在本页时，默认选中第一条并触发联动
    if (list.length > 0) {
      autoSelectWorkSheet(list);
    } else {
      // 无数据时清空选中引用，并刷新 BOM 与加载列表为空
      currentWorkSheet.value = null;
      resetFeedRows();
      bomGridApi.reload();
    }
    return { items: list, total: res?.total ?? 0 };
  });
}

/**
 * 工单列表自动选中第一条（数据渲染后执行，手动触发联动兜底）
 * @param list 工单列表
 * @returns 无返回值
 * @since 2026-09-03
 */
function autoSelectWorkSheet(list: any[]) {
  setTimeout(() => {
    const grid = workSheetGridApi.grid;
    if (!grid) {
      return;
    }
    const current = grid.getRadioRecord();
    const hit = list.some(
      (item: any) => item?.workSheetCode === current?.workSheetCode,
    );
    if (!hit) {
      grid.setRadioRow(list[0]);
      // setRadioRow 触发 radioChange 时 handleWorkSheetChange 会被再次调用，内部有幂等处理
      handleWorkSheetChange(list[0]);
    }
  }, 100);
}

// ========== ② BOM 列表表格（左栏，仅展示，无需选中） ==========
const bomGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    {
      field: 'materialCode',
      title: $t('materialLoadingDrawer.colMaterialCode'),
      minWidth: 110,
    },
    {
      field: 'materialName',
      title: $t('materialLoadingDrawer.colMaterialName'),
      minWidth: 150,
      align: 'left',
      headerAlign: 'center',
    },
    {
      field: 'bomUseQuantity',
      title: $t('materialLoadingDrawer.colBomQty'),
      minWidth: 90,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'standardQuantity',
      title: $t('materialLoadingDrawer.colStandardQty'),
      minWidth: 90,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    // {
    //   field: 'alreadyInputQuantity',
    //   title: $t('materialLoadingDrawer.colInputQty'),
    //   minWidth: 100,
    // },
  ],
  height: 380,
  proxyConfig: {
    ajax: {
      query: queryBomList,
    },
  },
  pagerConfig: {
    enabled: false,
  },
  rowConfig: { keyField: 'materialCode' },
  showOverflow: 'tooltip',
  stripe: true,
};

const [BomGrid, bomGridApi] = useVbenVxeGrid({ gridOptions: bomGridOptions });

/**
 * 查询生产物料清单：按当前选中工单号查询
 * @returns 物料清单分页数据（materialCode 料号、materialName 物料名称、bomUseQuantity BOM用量、standardQuantity 标准用量、alreadyInputQuantity 已投入数量）
 * @since 2026-09-03
 */
function queryBomList() {
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!workSheetCode) {
    return Promise.resolve({ items: [], total: 0 });
  }
  return getProductionBomList(workSheetCode).then((res: any) => {
    const list = Array.isArray(res) ? res : [];
    return { items: list, total: list.length };
  });
}

// ========== ③ 加载列表表格（右栏下方） ==========
/** 加载列表当前选中的行（装载/卸载未扫码时取该行的标签） */
const selectedFeedRow = ref<any>(null);

/** 加载列表单选变化事件：记录当前选中行 */
const feedGridEvents: any = {
  radioChange: ({ row }: any) => {
    selectedFeedRow.value = row ?? null;
  },
};

const feedGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      field: 'lotId',
      title: $t('materialLoadingDrawer.colLabelCode'),
      minWidth: 140,
    },
    {
      field: 'materialCode',
      title: $t('materialLoadingDrawer.colMaterialCode'),
      minWidth: 120,
    },
    {
      field: 'materialName',
      title: $t('materialLoadingDrawer.colMaterialName'),
      minWidth: 160,
      align: 'left',
      headerAlign: 'center',
    },
    {
      field: 'feedNumber',
      title: $t('materialLoadingDrawer.colFeedNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'nowNumber',
      title: $t('materialLoadingDrawer.colNowNumber'),
      minWidth: 100,
      align: 'right',
      headerAlign: 'center',
      formatter: ({ cellValue }: any) => formatThousands(cellValue),
    },
    {
      field: 'feedTime',
      title: $t('materialLoadingDrawer.colFeedTime'),
      minWidth: 160,
    },
  ],
  height: 300,
  // 初始数据按当前工单查询已投入记录，扫码后本地插入
  data: [],
  radioConfig: {
    highlight: true,
    trigger: 'row',
  },
  pagerConfig: {
    enabled: false,
  },
  showOverflow: 'tooltip',
  stripe: true,
};

const [FeedGrid, feedGridApi] = useVbenVxeGrid({
  gridEvents: feedGridEvents,
  gridOptions: feedGridOptions,
});

/**
 * 清空加载列表：移除表格内全部本地数据并重置选中行
 * @returns 无返回值
 * @since 2026-11-01
 */
function resetFeedRows() {
  selectedFeedRow.value = null;
  feedGridApi.grid?.loadData([]);
}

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
 * 加载加载列表初始数据：按当前工单号查询已投入材料记录
 * errorFlag 为 1 时仅弹窗提示，不影响表格加载
 * @returns 无返回值，工单号为空时清空列表
 * @since 2026-12-03 15:42:30
 */
function loadFeedRows() {
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!workSheetCode) {
    resetFeedRows();
    return;
  }
  return listFeedBySheet({ workSheetCode }).then((res: any) => {
    let list: any[] = [];
    if (Array.isArray(res)) {
      list = res;
    } else if (Array.isArray(res?.result)) {
      list = res.result;
    }
    if (Number(res?.errorFlag) === 1) {
      showFeedAlarm(res?.alarmMsg);
    }
    selectedFeedRow.value = null;
    feedGridApi.grid?.loadData(list);
  });
}

// ========== 扫码（标签ID） ==========
/**
 * 标签扫码：校验设备与工单后调用条码校验接口，成功后将标签详情加入加载列表
 * @returns 无返回值，未扫描、未选设备或未选工单时弹出警告
 * @since 2026-09-03
 */
function handleScan() {
  const tagCode = feedQuery.tagId?.trim();
  if (!tagCode) {
    message.warning($t('materialLoadingDrawer.scanEmpty'));
    return;
  }
  // 扫码前必须先选择设备
  if (!feedQuery.deviceCode) {
    message.warning($t('materialLoadingDrawer.plsSelectDevice'));
    return;
  }
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!workSheetCode) {
    message.warning($t('materialLoadingDrawer.plsSelectWorkSheet'));
    return;
  }
  return checkTagCode({ tagCode, workSheetCode }).then((res: any) => {
    message.success($t('materialLoadingDrawer.scanSuccess'));
    // 清空扫码内容，便于连续扫码
    feedQuery.tagId = '';
    // 接口返回的标签详情直接插入加载列表首行，不重新请求列表
    appendFeedRow(res, tagCode);
  });
}

/**
 * 将标签详情插入加载列表首行（本地插入，不触发列表重新查询）
 * @param res 标签详情（labelCode/materialCode/materialName/unit/packageNumber 等）
 * @param tagCode 扫码的标签ID，接口未返回 labelCode 时兜底使用
 * @returns 无返回值，详情为空时直接返回
 * @since 2026-10-31
 */
function appendFeedRow(res: any, tagCode: string) {
  if (!res) {
    return;
  }
  const row = {
    ...res,
    labelCode: res?.labelCode ?? tagCode,
    feedNumber: res?.feedNumber ?? res?.packageNumber,
    feedTime: res?.feedTime ?? dayjs().format('YYYY-MM-DD HH:mm:ss'),
  };
  feedGridApi.grid?.insertAt(row);
}

// ========== 装载 / 卸载 ==========
/**
 * 装载：将加载列表内的全部标签一次性批量提交
 * @returns 无返回值，校验不通过时弹出警告
 * @since 2026-10-31
 */
function handleLoad() {
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!workSheetCode) {
    message.warning($t('materialLoadingDrawer.plsSelectWorkSheet'));
    return;
  }
  const rows: any[] = feedGridApi.grid?.getTableData?.().fullData ?? [];
  if (rows.length === 0) {
    message.warning($t('materialLoadingDrawer.noLoadData'));
    return;
  }
  const equipCode = feedQuery.deviceCode ?? '';
  const payload = rows.map((row: any) => ({
    equipCode,
    tagId: row?.labelCode ?? '',
    workSheetCode,
  }));
  loadMaterial(payload).then(() => {
    message.success($t('materialLoadingDrawer.loadSuccess'));
    loadFeedRows();
  });
}

/**
 * 卸载：校验工单、设备与选中行后打开卸载弹窗，并按返回的剩余数量初始化卸载数量
 * @returns 无返回值，校验不通过时弹出警告
 * @since 2026-12-04 12:34:21
 */
function handleUnload() {
  const row = selectedFeedRow.value;
  if (!row) {
    message.warning($t('materialLoadingDrawer.plsSelectMaterial'));
    return;
  }
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!workSheetCode) {
    message.warning($t('materialLoadingDrawer.plsSelectWorkSheet'));
    return;
  }
  if (!feedQuery.deviceCode) {
    message.warning($t('materialLoadingDrawer.plsSelectDevice'));
    return;
  }
  // 打开卸载弹窗，卸载数量默认为当前剩余数量 nowNumber
  unloadRow.value = row;
  unloadForm.ratioM = 1;
  unloadForm.ratioEA = 1;
  unloadForm.currentM = convertToM(row.nowNumber);
  unloadShow.value = true;
}

// region 卸载弹窗（展示选中行信息 + 换算比）
// 卸载弹窗可见性
const unloadShow = ref(false);
// 卸载弹窗当前选中行数据
const unloadRow = ref<any>(null);
// 卸载表单：换算比（M/EA）与可编辑的卸载数量 M
const unloadForm = reactive<any>({
  ratioM: 1,
  ratioEA: 1,
  currentM: undefined,
});

/**
 * 将 EA 数量按换算比转换为 M 数量（ea * ratioM / ratioEA，四舍五入保留三位小数）
 * @param ea EA 数量，可为空值
 * @returns 换算后的 M 数量；参数或换算比为 0 时返回 0
 * @throws 不主动抛出异常
 * @since 2026-12-04 12:34:21
 */
function convertToM(ea: number | undefined) {
  const value = Number(ea ?? 0);
  const { ratioM, ratioEA } = unloadForm;
  if (!value || !ratioM || !ratioEA) {
    return 0;
  }
  return Math.round(value * (ratioM / ratioEA) * 1000) / 1000;
}

/**
 * 将 M 数量按换算比转换为 EA 数量（m * ratioEA / ratioM，四舍五入保留三位小数）
 * @param m M 数量，可为空值
 * @returns 换算后的 EA 数量；参数或换算比为 0 时返回 0
 * @throws 不主动抛出异常
 * @since 2026-12-04 12:34:21
 */
function convertToEA(m: number | undefined) {
  const value = Number(m ?? 0);
  const { ratioM, ratioEA } = unloadForm;
  if (!value || !ratioM || !ratioEA) {
    return 0;
  }
  return Math.round(value * (ratioEA / ratioM) * 1000) / 1000;
}

/** 换算前装载数量对应的 M 值：由投入数量 feedNumber 换算得到 */
const loadQtyM = computed(() => convertToM(unloadRow.value?.feedNumber));

/** 卸载数量 EA：由可编辑的 M 换算得到，提交时作为 number 字段 */
const unloadQtyEA = computed(() => convertToEA(unloadForm.currentM));

/** 可卸载的 M 最大值：不超过接口返回的剩余数量 nowNumber */
const maxUnloadM = computed(() => convertToM(unloadRow.value?.nowNumber));

/**
 * 确认卸载：校验数量后调用卸载接口，成功后刷新加载列表并关闭弹窗
 * @returns 无返回值，数量校验不通过时弹出警告
 * @throws 不主动抛出异常，接口失败由统一错误处理层提示
 * @since 2026-12-04 12:34:21
 */
function handleUnloadConfirm() {
  const row = unloadRow.value;
  const workSheetCode = currentWorkSheet.value?.workSheetCode;
  if (!row || !workSheetCode) {
    return;
  }
  const m = unloadForm.currentM;
  if (m === null || m === undefined || m === '') {
    message.warning($t('materialLoadingDrawer.plsInputUnloadQty'));
    return;
  }
  if (!(m > 0)) {
    message.warning($t('materialLoadingDrawer.unloadQtyInvalid'));
    return;
  }
  const qty = unloadQtyEA.value;
  if (!(qty > 0)) {
    message.warning($t('materialLoadingDrawer.unloadQtyInvalid'));
    return;
  }
  unloadMaterial({
    equipCode: feedQuery.deviceCode,
    number: qty,
    tagId: row.labelCode ?? row.lotId ?? '',
    workSheetCode,
  }).then(() => {
    message.success($t('materialLoadingDrawer.unloadSuccess'));
    handleUnloadClose();
    // 卸载成功后重新加载工单下剩余的投入记录
    loadFeedRows();
  });
}

/**
 * 关闭卸载弹窗并清空卸载相关状态
 * @returns 无返回值
 * @throws 不主动抛出异常
 * @since 2026-12-04 12:34:21
 */
function handleUnloadClose() {
  unloadShow.value = false;
  unloadRow.value = null;
  unloadForm.ratioM = 1;
  unloadForm.ratioEA = 1;
  unloadForm.currentM = undefined;
}
// endregion
// endregion

// ========== 查询 / 重置 ==========
/**
 * 触发工单列表查询
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleQuery() {
  workSheetGridApi.reload();
}

/**
 * 重置工单查询条件并刷新工单列表
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleReset() {
  query.planDateRange = getDefaultPlanDateRange();
  query.workSheetCode = '';
  workSheetGridApi.reload();
}

// ========== open / 关闭 ==========
/**
 * 打开材料加载抽屉
 * @param context 可选上下文：lineId 子产线ID（工单查询条件）、workSheetCode 目标工单号、subLineCode 子产线代码、deviceCode 设备代码、processCode 工序编码（加载子产线下拉）
 * @returns 无返回值
 * @since 2026-09-03
 */
function open(context?: any) {
  lineIdRef.value = context?.lineId;
  processCodeRef.value = context?.processCode ?? '';
  query.planDateRange = getDefaultPlanDateRange();
  query.workSheetCode = context?.workSheetCode ?? '';
  currentWorkSheet.value = null;
  selectedFeedRow.value = null;
  feedQuery.subLineCode = context?.subLineCode ?? '';
  feedQuery.deviceCode = context?.deviceCode ?? '';
  selectedEquipments.value = [];
  feedQuery.tagId = '';
  show.value = true;
  loadSubLineOptions();
  setTimeout(() => {
    // 抽屉重建后先清空加载列表本地数据，工单选中后再加载初始数据
    resetFeedRows();
    workSheetGridApi.reload();
  }, 100);
}

/**
 * 关闭前二次确认：确认后清空状态并关闭抽屉
 * @returns 无返回值
 * @since 2026-12-01
 */
function confirmClose() {
  Modal.confirm({
    title: $t('materialLoadingDrawer.closeConfirmTitle'),
    content: $t('materialLoadingDrawer.closeConfirmContent'),
    okText: $t('common.confirm'),
    cancelText: $t('common.cancel'),
    onOk: () => {
      handleClose();
    },
    onCancel: () => {
      show.value = true;
    },
  });
}

/**
 * 关闭材料加载抽屉并清空所有状态，回到初始状态
 * @returns 无返回值
 * @since 2026-09-03
 */
function handleClose() {
  show.value = false;
  lineIdRef.value = undefined;
  processCodeRef.value = '';
  subLineOptions.value = [];
  query.planDateRange = getDefaultPlanDateRange();
  query.workSheetCode = '';
  currentWorkSheet.value = null;
  selectedFeedRow.value = null;
  feedQuery.subLineCode = '';
  feedQuery.deviceCode = '';
  feedQuery.tagId = '';
  selectedEquipments.value = [];
  resetFeedRows();
  // 通知父组件刷新相关数据
  emit('close');
}

defineExpose({ open });
</script>

<template>
  <Drawer
    v-model:open="show"
    placement="top"
    height="100%"
    :title="$t('materialLoadingDrawer.title')"
    :destroy-on-close="true"
    :footer-style="{ textAlign: 'right' }"
    @close="confirmClose"
  >
    <div class="flex flex-col gap-4">
      <!-- ① 查询区域（上）：工单查询条件 -->
      <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
        <Form layout="inline" class="flex-wrap items-end gap-2">
          <FormItem :label="$t('workSheetSelect.planDateRange')">
            <RangePicker
              v-model:value="query.planDateRange"
              value-format="YYYY-MM-DD"
              :placeholder="[
                $t('workSheetSelect.planDateStart'),
                $t('workSheetSelect.planDateEnd'),
              ]"
            />
          </FormItem>
          <FormItem :label="$t('workSheetSelect.workOrder')">
            <Input
              v-model:value="query.workSheetCode"
              :placeholder="$t('workSheetSelect.workOrderPlaceholder')"
              allow-clear
              class="w-44"
              @press-enter="handleQuery"
            />
          </FormItem>
          <FormItem>
            <Space>
              <Button type="primary" @click="handleQuery">
                {{ $t('common.query') }}
              </Button>
              <Button @click="handleReset">
                {{ $t('common.reset') }}
              </Button>
            </Space>
          </FormItem>
        </Form>
      </div>

      <!-- ② 工单列表（中）：单选，有数据默认选中第一条并触发联动 -->
      <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
        <div class="font-bold">
          {{ $t('materialLoadingDrawer.workSheetList') }}
        </div>
        <WorkSheetGrid :grid-events="workSheetGridEvents" />
      </div>

      <!-- ③ 下半部分：Row 两栏布局 -->
      <Row :gutter="16">
        <!-- ③.1 左栏：BOM 列表（单选，默认选中第一条） -->
        <Col :xs="24" :lg="12">
          <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
            <div class="mb-2 font-bold">
              {{ $t('materialLoadingDrawer.bomList') }}
            </div>
            <BomGrid />
          </div>
        </Col>

        <!-- ③.2 右栏：加载列表（上方表单 + 下方表格） -->
        <Col :xs="24" :lg="12">
          <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
            <div class="mb-2 font-bold">
              {{ $t('materialLoadingDrawer.feedList') }}
            </div>
            <Form :model="feedQuery" class="mb-2">
              <FormItem
                :label="$t('materialLoadingDrawer.subLineCode')"
                :label-col="{ style: { width: '120px' } }"
                class="mb-2!"
              >
                <Select
                  v-model:value="feedQuery.subLineCode"
                  :options="subLineOptions"
                  :placeholder="$t('materialLoadingDrawer.subLineCode')"
                  allow-clear
                  class="w-full"
                />
              </FormItem>
              <Row :gutter="16">
                <Col :span="12">
                  <FormItem
                    :label="$t('materialLoadingDrawer.deviceCode')"
                    :label-col="{ style: { width: '120px' } }"
                    class="mb-2!"
                  >
                    <div class="flex gap-2">
                      <Input
                        v-model:value="feedQuery.deviceCode"
                        :placeholder="
                          $t('materialLoadingDrawer.deviceCodePlaceholder')
                        "
                        class="min-w-0 flex-1"
                        allow-clear
                        @press-enter="handleDeviceCodeEnter"
                      />
                      <Button
                        class="shrink-0"
                        @click="handleOpenEquipmentSelect"
                      >
                        {{ $t('materialLoadingDrawer.select') }}
                      </Button>
                    </div>
                  </FormItem>
                </Col>
                <Col :span="12">
                  <FormItem
                    :label="$t('materialLoadingDrawer.tagId')"
                    :label-col="{ style: { width: '120px' } }"
                    class="mb-2!"
                  >
                    <Input
                      v-model:value="feedQuery.tagId"
                      :placeholder="
                        $t('materialLoadingDrawer.tagIdPlaceholder')
                      "
                      allow-clear
                      @press-enter="handleScan"
                    />
                  </FormItem>
                </Col>
              </Row>
            </Form>
            <FeedGrid />
          </div>
        </Col>
      </Row>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button type="primary" @click="handleLoad">
          {{ $t('materialLoadingDrawer.load') }}
        </Button>
        <Button @click="handleUnload">
          {{ $t('materialLoadingDrawer.unload') }}
        </Button>
        <Button @click="confirmClose">
          {{ $t('materialLoadingDrawer.close') }}
        </Button>
      </div>
    </template>
  </Drawer>

  <!-- 卸载弹窗：展示单选行信息与换算比 -->
  <Modal
    v-model:open="unloadShow"
    :destroy-on-close="true"
    :title="$t('materialLoadingDrawer.unload')"
    width="750px"
    @close="handleUnloadClose"
    :footer-style="{ textAlign: 'right' }"
  >
    <Descriptions :column="2" bordered size="small">
      <!-- 第一行：材料LOTID + 换算比 -->
      <DescriptionsItem :label="$t('materialLoadingDrawer.lotId')">
        {{ unloadRow?.lotId ?? unloadRow?.labelCode }}
      </DescriptionsItem>
      <DescriptionsItem :label="$t('materialLoadingDrawer.convertRatio')">
        <div class="flex items-center gap-2">
          <InputNumber
            v-model:value="unloadForm.ratioM"
            :min="0"
            class="w-20"
            addon-after="M"
          />
          <Icon icon="mdi:arrow-right" class="ipc-fs-base" />
          <InputNumber
            v-model:value="unloadForm.ratioEA"
            :min="0"
            class="w-20"
            addon-after="EA"
          />
        </div>
      </DescriptionsItem>

      <!-- 第二行：材料代码 + 材料名称 占两格 -->
      <DescriptionsItem
        :label="$t('materialLoadingDrawer.colMaterialCode')"
        :span="2"
      >
        {{ unloadRow?.materialCode }}__{{ unloadRow?.materialName }}
      </DescriptionsItem>

      <!-- 第三行：换算前装载数量 占两格，feedNumber 换算为 M 后只读展示 -->
      <DescriptionsItem
        :label="$t('materialLoadingDrawer.preConvertQty')"
        :span="2"
      >
        <div class="flex items-center gap-2">
          <InputNumber
            :value="loadQtyM"
            :precision="3"
            disabled
            class="w-28"
            addon-after="M"
          />
          <Icon icon="mdi:arrow-right" class="ipc-fs-base" />
          <InputNumber
            :value="unloadRow?.feedNumber"
            :precision="3"
            disabled
            class="w-28"
            addon-after="EA"
          />
        </div>
      </DescriptionsItem>

      <!-- 第四行：卸载数量 占两格，M 可编辑，EA 按换算比联动显示 -->
      <DescriptionsItem
        :label="$t('materialLoadingDrawer.colUnloadQty')"
        :span="2"
      >
        <div class="flex items-center gap-2">
          <InputNumber
            v-model:value="unloadForm.currentM"
            :max="maxUnloadM"
            :min="0"
            :precision="3"
            class="w-28"
            addon-after="M"
          />
          <Icon icon="mdi:arrow-right" class="ipc-fs-base" />
          <InputNumber
            :value="unloadQtyEA"
            :precision="3"
            disabled
            class="w-28"
            addon-after="EA"
          />
        </div>
      </DescriptionsItem>
    </Descriptions>

    <template #footer>
      <Space>
        <Button @click="handleUnloadClose">
          {{ $t('common.cancel') }}
        </Button>
        <Button type="primary" @click="handleUnloadConfirm">
          {{ $t('materialLoadingDrawer.confirmUnload') }}
        </Button>
      </Space>
    </template>
  </Modal>

  <!-- 设备选择抽屉 -->
  <EquipmentSelectDrawer
    ref="equipmentDrawerRef"
    @select="handleEquipmentSelect"
  />
</template>
