<script setup lang="ts">
/**
 * [INPUT]: 依赖 vxe-table 适配器（VxeGridProps/useVbenVxeGrid）、#/api 的 EquipSelectItem 类型与 addLabelBatch/selectBom/selectPalletLabel 接口、@vben/locales 国际化、ant-design-vue 组件，以及 EquipmentSelectDrawer 设备选择抽屉。
 * [OUTPUT]: 对外提供 PackagingMaterialDrawer 物料加载/卸载抽屉组件（defineExpose({ open })）。
 * [POS]: 属于包装材料模块的物料加载/卸载业务组件，负责 BOM 展示、扫码加载、设备选择、加载确认与数量换算卸载。
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 16:40:00
 */
import type { VxeGridProps } from '#/adapter/vxe-table';
import type { EquipSelectItem } from '#/api';

import { computed, reactive, ref } from 'vue';

import { $t } from '@vben/locales';

// eslint-disable-next-line n/no-extraneous-import
import { Icon } from '@iconify/vue';
import {
  Button,
  Col,
  Descriptions,
  DescriptionsItem,
  Drawer,
  Form,
  Input,
  InputNumber,
  message,
  Modal,
  Row,
  Space,
} from 'ant-design-vue';

import { useVbenVxeGrid } from '#/adapter/vxe-table';
import {
  addLabelBatch,
  queryScadaEquipLedgerByCode,
  searchWeightRecordList,
  selectBom,
  selectPalletLabel,
  updateWeightLabel,
} from '#/api';
import EquipmentSelectDrawer from '#/util/component/drawers/EquipmentSelectDrawer.vue';

import { formatThousands } from '../formatter-util';

defineOptions({
  name: 'PackagingMaterialDrawer',
});

const emit = defineEmits<{
  refresh: [];
}>();

// 内部可见性状态（defineExpose({ open }) 模式）
const show = ref(false);

// region 基本信息（抽屉顶部 Descriptions 展示）
/**
 * 生成基本信息默认值，字段名与后台返回保持一致。
 * @returns {object} 基本信息默认值对象，含计划日期、工单、产线、产品等字段。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function getDefaultBaseInfo() {
  return {
    planDateStart: '',
    workSheetCode: '',
    lineCode: '',
    lineName: '',
    productCode: '',
    productName: '',
    workSheetPlanNumber: undefined,
    subLineCode: '',
    subLineName: '',
    unit: '',
    equipCode: '',
  };
}

// 基本信息：抽屉顶部 Descriptions 展示，字段名与后台返回保持一致
const baseInfo = reactive<any>(getDefaultBaseInfo());

// 查询条件：设备编码 + 扫码标签
const drawerQuery = reactive<any>({
  deviceCode: '',
  tagId: '',
});

/** 标签输入框实例（打开抽屉后自动聚焦） */
const tagIdRef = ref();

/** 设备选择抽屉 ref */
const equipmentDrawerRef = ref();

/** 已选设备列表（打开抽屉时恢复选中状态） */
const selectedEquipments = ref<EquipSelectItem[]>([]);

/**
 * 打开设备选择抽屉，并传入已选设备用于恢复选中状态。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleOpenEquipmentSelect() {
  // 带上当前工单的子产线代码，用于过滤设备列表
  equipmentDrawerRef.value?.open(
    selectedEquipments.value,
    true,
    1,
    baseInfo.subLineCode,
  );
}

/**
 * 设备选择回调：保存已选设备列表并回填设备编码。
 * @param {EquipSelectItem[]} rows - 设备选择抽屉返回的已选设备列表。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleEquipmentSelect(rows: EquipSelectItem[]) {
  selectedEquipments.value = rows || [];
  if (rows && rows.length > 0) {
    drawerQuery.deviceCode = rows[0]?.equipmentCode || '';
  }
}

/**
 * 设备编码回车查询：按输入的设备编码查询台账详情，
 * 将返回的设备对象回填到已选设备列表并回显设备编码，查询结果为空时提示。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常，查询失败时由请求层统一提示。
 * @since 2026-11-27 00:00:00
 */
function handleDeviceCodeEnter() {
  const code = drawerQuery.deviceCode?.trim();
  if (!code) {
    return;
  }
  queryScadaEquipLedgerByCode(code).then((res: any) => {
    if (!res?.equipmentCode) {
      selectedEquipments.value = [];
      message.warning($t('packagingMaterialDrawer.deviceNotFound'));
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
    drawerQuery.deviceCode = res.equipmentCode ?? code;
  });
}
// endregion

// region BOM 列表（左，数据来源接口 selectBom，参数 baseInfo.id）
// BOM 网格配置：材料/数量/需求/单位列，数据由 selectBom 接口按 lotId 查询
const bomGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    {
      field: 'materialName',
      title: $t('packagingMaterialDrawer.colMaterialName'),
      minWidth: 140,
      align: 'left',
      headerAlign: 'center',
    },
    {
      field: 'materialCode',
      title: $t('packagingMaterialDrawer.colMaterialCode'),
      minWidth: 120,
    },
    {
      field: 'quantity',
      title: $t('packagingMaterialDrawer.colBomQty'),
      minWidth: 120,
      align: 'right',
      headerAlign: 'center',
      // 数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : formatThousands(Number(cellValue).toFixed(3)),
    },
    {
      field: 'productWt',
      title: $t('packagingMaterialDrawer.colRequiredQty'),
      minWidth: 120,
      align: 'right',
      headerAlign: 'center',
      // 数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : formatThousands(Number(cellValue).toFixed(3)),
    },
    {
      field: 'unit',
      title: $t('packagingMaterialDrawer.colUnit'),
      minWidth: 80,
    },
  ],
  height: 370,
  proxyConfig: {
    ajax: {
      query: async () => {
        if (baseInfo.id === null || baseInfo.id === undefined) {
          return { total: 0, items: [] };
        }
        try {
          const res: any = await selectBom({ lotId: baseInfo.id });
          const list = Array.isArray(res) ? res : (res?.list ?? []);
          return { total: list.length, items: list };
        } catch {
          return { total: 0, items: [] };
        }
      },
    },
  },
  pagerConfig: {
    enabled: false,
  },
  stripe: true,
  toolbarConfig: { custom: false, refresh: false, zoom: false },
};

const [BomGrid, bomGridApi] = useVbenVxeGrid({ gridOptions: bomGridOptions });
// endregion

// region 加载列表（右，可多选）
// 已扫码加载的物料列表数据
const loadData = ref<any[]>([]);

/** 打开抽屉时带入的包装类型筛选值（3 单包 / 4 多包 / 5 料包） */
const selectedPackTypes = ref<number[]>([]);

/** 加载列表查询请求序号（用于丢弃过期响应） */
let loadQueryToken = 0;
/** 最近一次成功查询的加载列表结果（过期请求直接复用它，避免表格闪烁清空） */
let loadLastResult: any = { items: [], total: 0 };

/** 包装类型单选组选项：3 单包 / 4 多包 / 5 料包 */
const packTypeOptions = [
  { label: $t('packagingMaterialDrawer.packTypeSingle'), value: 3 },
  { label: $t('packagingMaterialDrawer.packTypeMulti'), value: 4 },
  { label: $t('packagingMaterialDrawer.packTypeBag'), value: 5 },
];

// 加载列表网格配置：单选列 + 物料代码/名称/加载数量/包装类型/单位，数量/包装类型/单位列支持插槽自定义
const loadGridOptions: VxeGridProps<any> = {
  rowClassName: 'ipc-grid-row',
  headerRowClassName: 'ipc-grid-header-row',
  align: 'center',
  border: true,
  columns: [
    { type: 'radio', width: 50, title: '' },
    {
      field: 'materialCode',
      title: $t('packagingMaterialDrawer.colMaterialCode'),
      minWidth: 140,
    },
    {
      field: 'materialName',
      title: $t('packagingMaterialDrawer.colMaterialName'),
      minWidth: 140,
      align: 'left',
      headerAlign: 'center',
    },
    {
      field: 'actualWt',
      title: $t('packagingMaterialDrawer.colLoadQty'),
      minWidth: 120,
      align: 'right',
      headerAlign: 'center',
      // 数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : formatThousands(Number(cellValue).toFixed(3)),
    },
    {
      field: 'issueWt',
      title: $t('packagingMaterialDrawer.colRemainQty'),
      minWidth: 110,
      align: 'right',
      headerAlign: 'center',
      // 数量保留三位小数
      formatter: ({ cellValue }: any) =>
        cellValue === null || cellValue === undefined || cellValue === ''
          ? ''
          : formatThousands(Number(cellValue).toFixed(3)),
    },
    {
      field: 'unit',
      title: $t('packagingMaterialDrawer.colUnit'),
      minWidth: 80,
    },
    {
      field: 'packType',
      title: $t('packagingMaterialDrawer.colPackType'),
      minWidth: 220,
      slots: { default: 'load_packType' },
    },
  ],
  height: 280,
  stripe: true,
  radioConfig: {
    trigger: 'row',
  },
  pagerConfig: {
    enabled: false,
  },
  toolbarConfig: { custom: false, refresh: false, zoom: false },
  proxyConfig: {
    ajax: {
      query: () => {
        // 请求序号：连续触发的查询中，只采用最后一次请求的结果，避免旧响应覆盖新数据
        const token = ++loadQueryToken;
        if (baseInfo.id === null || baseInfo.id === undefined) {
          loadData.value = [];
          loadLastResult = { items: [], total: 0 };
          return Promise.resolve(loadLastResult);
        }
        const params: any = {
          workSheetId: baseInfo.id,
          equipCode: baseInfo.equipCode,
        };
        // 包装类型筛选：外部面板多选值转逗号分隔字符串，未选时不过滤
        const type = selectedPackTypes.value.join(',');
        if (type) {
          params.type = type;
        }
        return searchWeightRecordList(params)
          .then((res: any) => {
            // 已有更新的查询发出时丢弃本次结果，保留当前展示数据
            if (token !== loadQueryToken) {
              return loadLastResult;
            }
            const list = res?.list ?? res ?? [];
            // 记录查询时的加载数量快照，仅用于卸载输入框的最大值判断
            list.forEach((item: any) => {
              item.actualWtCopy = item.actualWt;
            });
            loadData.value = list;
            loadLastResult = { items: list, total: list.length };
            return loadLastResult;
          })
          .catch(() => loadLastResult);
      },
    },
  },
};

const [LoadGrid, loadGridApi] = useVbenVxeGrid({
  gridOptions: loadGridOptions,
});
// endregion

// region open / 关闭时状态清理
/**
 * 打开物料加载抽屉：透传外部行数据到基本信息，并刷新 BOM 与加载列表。
 * @param {object} [row] - 外部传入的工单/批次行数据，含 id 等非展示字段。
 * @param {number[]} [packTypes] - 外部面板已选包装类型数组，用于加载列表筛选。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-12-03 16:40:00
 */
function open(row?: any, packTypes: number[] = []) {
  // 透传外部表单全部字段（含 id 等非展示字段），未传字段用默认值兜底
  Object.assign(baseInfo, getDefaultBaseInfo(), row);
  selectedPackTypes.value = Array.isArray(packTypes) ? [...packTypes] : [];
  show.value = true;
  // 抽屉渲染完成后聚焦标签输入框，便于直接扫码
  setTimeout(() => {
    tagIdRef.value?.focus();
  }, 500);
  setTimeout(() => {
    // BOM 列表与加载列表均按 baseInfo.id 请求接口
    bomGridApi.reload();
    loadGridApi.reload();
  }, 100);
}

/**
 * 卸载物料：校验已单选一行后，打开卸载抽屉并回填换算比与当前数量。
 * @returns {void} 无返回值，校验不通过时弹出警告。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleUnload() {
  const row: any = loadGridApi.grid.getRadioRecord();
  if (!row) {
    message.warning($t('packagingMaterialDrawer.plsSelectRow'));
    return;
  }
  // 未保存（无 id）的行无法调用卸载接口，直接从表格中删除该行
  if (row.id === null || row.id === undefined || row.id === '') {
    removeLoadRow(row);
    message.success($t('packagingMaterialDrawer.unloadSuccess'));
    return;
  }
  // 打开卸载抽屉，数据为当前单选行
  unloadRow.value = row;
  unloadForm.ratioM = 1;
  unloadForm.ratioEA = 1;
  // 卸载数量 EA 对应 issueWt，换算为 M 后作为可编辑输入框的初始值
  unloadForm.currentM = convertToM(row.issueWt);
  unloadShow.value = true;
}

/**
 * 从加载列表中删除指定行（未保存的临时行无法调用接口，仅在本地移除）。
 * @param {object} row - 需要删除的加载列表行。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-11-16 00:00:00
 */
function removeLoadRow(row: any) {
  const key = row?.scanLabel ?? row?.id;
  loadData.value = loadData.value.filter(
    (r: any) => (r.scanLabel ?? r.id) !== key,
  );
  loadGridApi.grid.loadData([...loadData.value]);
}

/**
 * 加载物料：校验设备与加载数据后调用批量保存接口，成功后刷新列表并关闭抽屉。
 * @returns {Promise<void>} 无返回值，成功后触发成功提示并关闭抽屉。
 * @throws 接口失败时由统一错误处理层提示，此处不额外捕获。
 * @since 2026-09-02 00:00:00
 */
async function handleLoad() {
  // 1. 判断设备是否选中
  if (!drawerQuery.deviceCode) {
    message.warning($t('packagingMaterialDrawer.plsSelectDevice'));
    return;
  }
  // 2. 获取表格中加载数量不为 0 且没有 id 的数据（已有 id 的为已保存记录，不重复提交）
  const rows = loadGridApi.grid
    .getTableData()
    .tableData.filter(
      (row: any) =>
        Number(row.actualWt) > 0 &&
        (row.id === null || row.id === undefined || row.id === ''),
    );
  if (rows.length === 0) {
    message.warning($t('packagingMaterialDrawer.noLoadData'));
    return;
  }
  // 3. 校验加载数量不为 0 的数据是否都已选择包装类型
  if (rows.some((row: any) => !row.packType)) {
    message.warning($t('packagingMaterialDrawer.plsSelectPackType'));
    return;
  }
  // 4. 包装数据并调用批量保存接口
  const params = rows.map((row: any) => ({
    actualWt: row.actualWt,
    // lotId: baseInfo.id,
    lotId: '',
    workSheetId: baseInfo.id,
    materialCode: row.materialCode,
    materialName: row.materialName,
    scanLabel: row.scanLabel,
    unit: row.unit,
    palletLabel: drawerQuery.deviceCode,
    packType: row.packType,
    equipCode: baseInfo.equipCode,
  }));
  addLabelBatch(params).then(() => {
    message.success($t('packagingMaterialDrawer.loadSuccess'));
    emit('refresh');
    loadGridApi.reload();
    // handleClose();
  });
}

/**
 * 扫码查询物料：按标签调用接口，相同标签覆盖原记录，成功后清空扫码框便于连续扫码。
 * @returns {Promise<void>} 无返回值，查询失败时弹出错误提示。
 * @throws 接口失败时由统一错误处理层提示，此处仅弹出扫码失败提示。
 * @since 2026-09-02 00:00:00
 */
function handleScan() {
  // 扫码前必须先选择设备
  if (!drawerQuery.deviceCode) {
    message.warning($t('packagingMaterialDrawer.plsSelectDevice'));
    return;
  }
  const label = drawerQuery.tagId?.trim();
  if (!label) {
    message.warning($t('packagingMaterialDrawer.scanEmpty'));
    return;
  }
  selectPalletLabel(label).then((res: any) => {
    if (!res) {
      message.error($t('packagingMaterialDrawer.scanFail'));
      return;
    }
    // 校验物料是否属于当前工序 BOM：BOM 中不存在该物料编码则提示并不入列表
    const bomRows: any[] = bomGridApi.grid?.getTableData().fullData ?? [];
    const matched = bomRows.some(
      (b: any) => b.materialCode === res.materialCode,
    );
    if (!matched) {
      message.warning($t('packagingMaterialDrawer.labelNotApplicable'));
      return;
    }
    const row = {
      ...res,
      loadQty: res.actualWt ?? res.loadQty ?? 1,
      // 包装类型取当前选中设备的 model
      packType: Number(selectedEquipments.value[0]?.model),
    };
    // 根据 scanLabel 判重：已存在则覆盖原记录，否则追加
    const index = loadData.value.findIndex(
      (r) => r.scanLabel === row.scanLabel,
    );
    // 记录扫码时的加载数量快照，仅用于卸载输入框的最大值判断
    row.actualWtCopy = row.actualWt;
    if (index === -1) {
      loadData.value.push(row);
      message.success($t('packagingMaterialDrawer.scanSuccess'));
    } else {
      loadData.value.splice(index, 1, row);
      message.info($t('packagingMaterialDrawer.scanUpdated'));
    }
    loadGridApi.grid.loadData([...loadData.value]);
    // 清空扫码框，便于连续扫码
    drawerQuery.tagId = '';
  });
}

/**
 * 关闭前二次确认：确认后清空状态并关闭抽屉
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-12-01 00:00:00
 */
function confirmClose() {
  Modal.confirm({
    title: $t('packagingMaterialDrawer.closeConfirmTitle'),
    content: $t('packagingMaterialDrawer.closeConfirmContent'),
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
 * 关闭物料加载抽屉：清空基本信息、查询条件与两个表格数据，并连带关闭卸载抽屉。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleClose() {
  // 关闭时清空所有状态，回到初始状态
  Object.assign(baseInfo, getDefaultBaseInfo());
  selectedPackTypes.value = [];
  drawerQuery.deviceCode = '';
  drawerQuery.tagId = '';
  loadData.value = [];
  // 重置查询缓存与序号，避免下次打开复用上一次结果
  loadLastResult = { items: [], total: 0 };
  loadQueryToken += 1;
  loadGridApi.grid?.reloadData([]);
  bomGridApi.grid?.reloadData([]);
  handleUnloadClose();

  show.value = false;
}

// region 卸载抽屉（展示单选行信息 + 换算比）
// 卸载抽屉可见性
const unloadShow = ref(false);
// 卸载抽屉当前选中行数据
const unloadRow = ref<any>(null);
// 卸载表单：换算比（M/EA）与可编辑的卸载数量 M
const unloadForm = reactive<any>({
  ratioM: 1,
  ratioEA: 1,
  currentM: undefined,
});

/**
 * 将 EA 数量按换算比转换为 M 数量（ea * ratioM / ratioEA，四舍五入保留三位小数）。
 * @param {number} ea - EA 数量，可为空值。
 * @returns {number} 换算后的 M 数量；参数或换算比为 0 时返回 0。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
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
 * 将 M 数量按换算比转换为 EA 数量（m * ratioEA / ratioM，四舍五入保留三位小数）。
 * @param {number} m - M 数量，可为空值。
 * @returns {number} 换算后的 EA 数量；参数或换算比为 0 时返回 0。
 * @throws 不主动抛出异常。
 * @since 2026-11-29 00:00:00
 */
function convertToEA(m: number | undefined) {
  const value = Number(m ?? 0);
  const { ratioM, ratioEA } = unloadForm;
  if (!value || !ratioM || !ratioEA) {
    return 0;
  }
  return Math.round(value * (ratioEA / ratioM) * 1000) / 1000;
}

/** 加载数量换算为 M：只读展示 */
const loadQtyM = computed(() => convertToM(unloadRow.value?.actualWt));

/** 卸载数量 EA：由可编辑的 M 换算得到，提交时作为 actualWt */
const unloadQtyEA = computed(() => convertToEA(unloadForm.currentM));

/** 卸载数量 M 的最大值：不超过加载数量快照 */
const maxUnloadM = computed(() => convertToM(unloadRow.value?.actualWtCopy));

/**
 * 确认卸载：更新加载列表中的加载数量；数量为 0 时从列表移除该行。
 * @returns {void} 无返回值，操作成功后触发成功提示。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleUnloadConfirm() {
  const row = unloadRow.value;
  if (!row) {
    return;
  }
  // 未保存（无 id）的行无法调用卸载接口，直接从表格中删除该行
  if (row.id === null || row.id === undefined || row.id === '') {
    removeLoadRow(row);
    message.success($t('packagingMaterialDrawer.unloadSuccess'));
    handleUnloadClose();
    return;
  }
  const m = unloadForm.currentM;
  if (m === null || m === undefined || m === '') {
    message.warning($t('packagingMaterialDrawer.plsInputQty'));
    return;
  }
  if (!(m > 0)) {
    message.warning($t('packagingMaterialDrawer.unloadQtyInvalid'));
    return;
  }
  // 接口仍接收 EA 数量，由可编辑的 M 按换算比换算得到
  const wt = unloadQtyEA.value;
  if (!(wt > 0)) {
    message.warning($t('packagingMaterialDrawer.unloadQtyInvalid'));
    return;
  }
  updateWeightLabel({ id: row.id, actualWt: wt }).then(() => {
    message.success($t('packagingMaterialDrawer.unloadSuccess'));
    handleUnloadClose();
    // 卸载成功后重新加载加载列表
    loadGridApi.reload();
    // 通知父组件刷新（与加载成功后的 refresh 事件保持一致）
    emit('refresh');
  });
}

/**
 * 关闭卸载抽屉并清空卸载相关状态（选中行、换算比、当前数量）。
 * @returns {void} 无返回值。
 * @throws 不主动抛出异常。
 * @since 2026-09-02 00:00:00
 */
function handleUnloadClose() {
  unloadShow.value = false;
  unloadRow.value = null;
  unloadForm.ratioM = 1;
  unloadForm.ratioEA = 1;
  unloadForm.currentM = undefined;
}
// endregion

defineExpose({ open });
// endregion
</script>

<template>
  <Drawer
    v-model:open="show"
    placement="top"
    height="100%"
    :destroy-on-close="true"
    :title="$t('packagingMaterialDrawer.materialLoadDrawer')"
    @close="confirmClose"
    :footer-style="{ textAlign: 'right' }"
  >
    <div class="flex flex-col gap-4">
      <!-- 1. 基本信息（每行 3 个） -->
      <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
        <Descriptions :column="{ xs: 1, md: 3 }" bordered>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoInstructionDate')"
          >
            {{ baseInfo.planDateStart }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoWorkOrder')"
          >
            {{ baseInfo.workSheetCode }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('packagingMaterialDrawer.infoLineCode')">
            {{ baseInfo.lineCode }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('packagingMaterialDrawer.infoLineName')">
            {{ baseInfo.lineName }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoProductCode')"
          >
            {{ baseInfo.productCode }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoProductName')"
          >
            {{ baseInfo.productName }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoInstructionQty')"
          >
            {{ baseInfo.workSheetPlanNumber }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoSubLineCode')"
          >
            {{ baseInfo.subLineCode }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoSubLineName')"
          >
            {{ baseInfo.subLineName }}
          </DescriptionsItem>
          <DescriptionsItem :label="$t('packagingMaterialDrawer.infoUnit')">
            {{ baseInfo.unit }}
          </DescriptionsItem>
          <DescriptionsItem
            :label="$t('packagingMaterialDrawer.infoEquipCode')"
          >
            {{ baseInfo.equipCode }}
          </DescriptionsItem>
        </Descriptions>
      </div>

      <!-- 2. 左右布局：左 BOM 列表 / 右 加载列表 -->
      <Row :gutter="16">
        <Col :xs="24" :lg="12">
          <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
            <div class="mb-2 font-bold">
              {{ $t('packagingMaterialDrawer.bomList') }}
            </div>
            <BomGrid />
          </div>
        </Col>
        <Col :xs="24" :lg="12">
          <div class="rounded-lg border border-border bg-card p-3 shadow-sm">
            <div class="mb-2 font-bold">
              {{ $t('packagingMaterialDrawer.loadList') }}
            </div>
            <Form layout="vertical" :model="drawerQuery" class="mb-2">
              <Row :gutter="12">
                <Col :xs="12" :sm="12">
                  <Form.Item :label="$t('packagingMaterialDrawer.deviceCode')">
                    <div class="flex gap-2">
                      <Input
                        v-model:value="drawerQuery.deviceCode"
                        :placeholder="
                          $t('packagingMaterialDrawer.deviceCodePlaceholder')
                        "
                        allow-clear
                        @press-enter="handleDeviceCodeEnter"
                      />
                      <Button @click="handleOpenEquipmentSelect">
                        {{ $t('packagingMaterialDrawer.select') }}
                      </Button>
                    </div>
                  </Form.Item>
                </Col>
                <Col :xs="12" :sm="12">
                  <Form.Item :label="$t('packagingMaterialDrawer.tagId')">
                    <Input
                      ref="tagIdRef"
                      v-model:value="drawerQuery.tagId"
                      :placeholder="
                        $t('packagingMaterialDrawer.tagIdPlaceholder')
                      "
                      allow-clear
                      @press-enter="handleScan"
                    />
                  </Form.Item>
                </Col>
              </Row>
            </Form>
            <LoadGrid>
              <template #toolbar-tools></template>
              <!-- 包装类型：直接展示文本（3单包/4多包/5料包） -->
              <template #load_packType="{ row }">
                {{
                  packTypeOptions.find((o: any) => o.value === row.packType)
                    ?.label ?? ''
                }}
              </template>
            </LoadGrid>
          </div>
        </Col>
      </Row>
    </div>

    <template #footer>
      <div class="flex justify-end gap-2">
        <Button @click="handleUnload">
          {{ $t('packagingMaterialDrawer.unload') }}
        </Button>
        <Button type="primary" @click="handleLoad">
          {{ $t('packagingMaterialDrawer.materialLoad') }}
        </Button>
        <Button @click="confirmClose">
          {{ $t('packagingMaterialDrawer.close') }}
        </Button>
      </div>
    </template>
  </Drawer>

  <!-- 卸载抽屉：展示单选行信息与换算比 -->
  <Modal
    v-model:open="unloadShow"
    :destroy-on-close="true"
    :title="$t('packagingMaterialDrawer.unload')"
    width="750px"
    @close="handleUnloadClose"
    :footer-style="{ textAlign: 'right' }"
  >
    <Descriptions :column="2" bordered size="small">
      <!-- 第一行：材料LOTID + 换算比 -->
      <DescriptionsItem :label="$t('packagingMaterialDrawer.lotId')">
        {{ unloadRow?.scanLabel }}
      </DescriptionsItem>
      <DescriptionsItem :label="$t('packagingMaterialDrawer.convertRatio')">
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

      <!-- 第二行：材料代码 占两格 -->
      <DescriptionsItem
        :label="$t('packagingMaterialDrawer.colMaterialCode')"
        :span="2"
      >
        {{ unloadRow?.materialCode }}__{{ unloadRow?.materialName }}
      </DescriptionsItem>

      <!-- 第三行：加载数量 占两格，actualWt 换算为 M 后只读展示 -->
      <DescriptionsItem
        :label="$t('packagingMaterialDrawer.preConvertQty')"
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
            :value="unloadRow?.actualWt"
            :precision="3"
            disabled
            class="w-28"
            addon-after="EA"
          />
        </div>
      </DescriptionsItem>

      <!-- 第四行：卸载数量 占两格，M 可编辑，EA 对应 issueWt 按换算比联动显示 -->
      <DescriptionsItem
        :label="$t('packagingMaterialDrawer.colUnloadQty')"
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
          {{ $t('packagingMaterialDrawer.cancel') }}
        </Button>
        <Button type="primary" @click="handleUnloadConfirm">
          {{ $t('packagingMaterialDrawer.confirmUnload') }}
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
