/**
 * [INPUT]: 依赖 qs 序列化参数与 requestClient 调用 MES 包装作业接口
 * [OUTPUT]: 对外提供包装作业相关 API 函数
 * [POS]: IPC API 的 flow 模块，供包装工序组件调用
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 16:20:00
 */
// eslint-disable-next-line n/no-extraneous-import
import qs from 'qs';

import { requestClient } from '#/api/request';

/**
 * 根据工序获取子产线列表
 * @param processCode 工序编码（如 SCBZ）
 * @returns 子产线列表（id 子产线ID、lineId 产线ID、subLineCode 子产线编码、subLineName 子产线名称）
 * @since 2026-09-03
 */
export function searchSubLineByProcessCode(processCode: string) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/produce/subLine/searchByProcessCode?${qs.stringify({ processCode })}`,
  );
}

/**
 * 按工序查询左右子产线配对列表
 * @param processType 工序类型（路径参数）
 * @returns 配对列表（subLineCode/subLineName 左边子产线、subBLineCode/subBLineName 右边子产线）
 * @since 2026-11-09
 */
export function searchSubLinePairsByProcessType(processType: number) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/produce/subLine/searchSub/${processType}`,
  );
}

/**
 * 条件查询工单列表
 * @param params 查询参数
 * @param params.lineId 子产线ID
 * @param params.isAsc 排序：1 正序、-1 倒序
 * @param params.pageNum 页码
 * @param params.pageSize 每页展示条数
 * @param params.planDateStart 指示日期开始时间
 * @param params.planDateEnd 指示日期结束时间
 * @param params.workSheetCode 工单号
 * @param params.status 状态：1进行中、2已完成
 * @returns 分页工单列表（results 工单数组、total 总数、count 页数）
 * @since 2026-09-03
 */
export function searchWorkSheetList(params: {
  isAsc: number;
  lineId?: number;
  pageNum: number;
  pageSize: number;
  planDateEnd?: string;
  planDateStart?: string;
  status?: number;
  workSheetCode?: string;
}) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/plan/worksheet/search?${qs.stringify(params)}`,
  );
}

/**
 * 蔬菜包装工步-工单信息查询
 * @param workSheetCode 工单号
 * @returns 工单信息（workSheetCode 工单号、lineName 产线名称、productCode 产品编号、productName 产品名称、remark 备注、planNumber 指示数量、finishNumber 生产数量、cartCount 推车数量、measureCount 测量总条数）
 * @since 2026-09-03
 */
export function queryWorkSheetInfo(workSheetCode: string) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/queryWorkSheetInfo?workSheetCode=${workSheetCode}`,
  );
}

/**
 * 根据工单获取生产物料清单（蔬菜包装）
 * @param workSheetCode 工单号
 * @returns 生产物料清单（materialCode 料号、materialName 物料名称、bomUseQuantity BOM用量、standardQuantity 生产标准用量、alreadyInputQuantity 已投入数量）
 * @since 2026-09-03
 */
export function getProductionBomList(workSheetCode: string) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/getProductionBomList?workSheetCode=${workSheetCode}`,
  );
}

/**
 * 大车批次绑定记录查询
 * @param workSheetCode 工单号
 * @returns 大车批次绑定记录列表（id 大车投入记录ID、cartCode 大车编号、cartBindWorkSheetTime 大车投入工单时间、state 状态：1 wait 待机、2 proc 生产）
 * @since 2026-09-03
 */
export function getLoadingLotList(workSheetCode: string) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/getLoadingLotList?workSheetCode=${workSheetCode}`,
  );
}

/**
 * 大车投入
 * @param data 提交数据
 * @param data.cartCode 大车编码
 * @param data.operatorCode 操作人编号
 * @param data.workSheetCode 工单号
 * @returns 操作结果
 * @since 2026-11-20
 */
export function cartInput(data: {
  cartCode: string;
  operatorCode: string;
  workSheetCode: string;
}) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/cartInput`,
    data,
  );
}

/**
 * 大车删除
 * @param data 提交数据
 * @param data.cartCode 大车编码
 * @param data.workSheetCode 工单号（可选，按接口实际要求决定是否携带）
 * @returns 操作结果
 * @since 2026-09-03
 */
export function cancelCartInput(data: {
  cartCode: string;
  workSheetCode?: string;
}) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/cartInputCancel`,
    data,
  );
}

/**
 * 大车业绩注册
 * @param data 提交数据
 * @param data.cartCode 大车编码
 * @param data.quantity 数量
 * @param data.workSheetCode 当前工单号
 * @returns 操作结果
 * @since 2026-09-03
 */
export function registerPerformance(data: {
  cartCode: string;
  quantity: number;
  workSheetCode: string;
}) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/performanceRegister`,
    data,
  );
}

/**
 * 大车业绩取消
 * @param data 提交数据
 * @param data.cartCode 大车编码
 * @param data.lotId 批次 LOT ID
 * @returns 操作结果
 * @since 2026-09-03
 */
export function cancelPerformance(data: { cartCode: string; lotId: string }) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/performanceCancel`,
    data,
  );
}

/**
 * 工单开始/结束
 * @param data 提交数据
 * @param data.workSheetCode 工单号
 * @param data.status 操作码：1开始、2结束
 * @param data.operator 操作人工号
 * @returns 操作结果
 * @since 2026-12-03 15:35:16
 */
export function startOrEndWork(data: {
  operator: string;
  status: number;
  workSheetCode: string;
}) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/startOrEndWork`,
    data,
  );
}

/**
 * 校验条码
 * @param params 查询参数
 * @param params.tagCode 标签ID
 * @param params.workSheetCode 工单号
 * @returns 标签详情（labelCode 标签条码、materialCode 料号、materialName 物料名称、unit 单位、packageNumber 标签数量/投入量、produceDate 制造日期、validDate 有效期、batchCode 批次号）
 * @since 2026-09-03
 */
export function checkTagCode(params: {
  tagCode: string;
  workSheetCode: string;
}) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/checkTagCode?${qs.stringify(params)}`,
  );
}

/**
 * 材料装载（批量）
 * @param data 提交的标签列表
 * @param data[].tagId 标签ID
 * @param data[].workSheetCode 工单号
 * @param data[].equipCode 投入的设备编号
 * @returns 操作结果
 * @since 2026-09-03
 */
export function loadMaterial(
  data: Array<{ equipCode: string; tagId: string; workSheetCode: string }>,
) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/materialLoading`,
    data,
  );
}

/**
 * 材料卸载
 * @param data 提交数据
 * @param data.tagId 标签ID
 * @param data.workSheetCode 工单号
 * @param data.equipCode 设备编号
 * @param data.number 最终卸载数量
 * @returns 操作结果
 * @since 2026-09-03
 */
export function unloadMaterial(data: {
  equipCode: string;
  number: number;
  tagId: string;
  workSheetCode: string;
}) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/materialUnloading`,
    data,
  );
}

/**
 * 大车删除
 * @param data 提交数据
 * @param data.cartCode 大车编码
 * @param data.workSheetCode 工单号
 * @returns 操作结果
 * @since 2026-11-01
 */
export function deleteCart(data: { cartCode: string; workSheetCode: string }) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/cartDelete`,
    data,
  );
}

/**
 * 已投入标签记录
 */
export interface FeedBySheetItem {
  /** 投入设备编号 */
  feedEquipCode?: string;
  /** 投入设备名称 */
  feedEquipName?: string;
  /** 投入量 */
  feedNumber?: number;
  /** 料号 */
  materialCode?: string;
  /** 物料名称 */
  materialName?: null | string;
  /** 剩余数量 */
  nowNumber?: number;
  /** 单位 */
  unit?: null | string;
  /** 标签 LOT ID */
  lotId?: string;
}

/**
 * 已投入标签记录查询结果
 */
export interface ListFeedBySheetResult {
  /** 异常内容：errorFlag 为 1 时用于弹窗提示 */
  alarmMsg: string;
  /** 异常标记：1 有错误提示，0 正常 */
  errorFlag: number;
  /** 已投入标签列表 */
  result: FeedBySheetItem[];
}

/**
 * 根据物料清单获取材料加载列表
 * @param params 查询参数
 * @param params.workSheetCode 工单号
 * @param params.materialCode 料号
 * @returns 已投入标签记录及异常提示信息
 * @since 2026-12-03 15:42:30
 */
export function listFeedBySheet(params: {
  materialCode?: string;
  workSheetCode?: string;
}): Promise<ListFeedBySheetResult> {
  return requestClient.get<ListFeedBySheetResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/listFeedBySheet?${qs.stringify(params)}`,
  );
}

/**
 * 蔬菜包装打印内容
 */
export interface PackagingPrintContent {
  /** 批次 LOT ID */
  lotId: string;
  /** 设备名称 */
  equipName: string;
  /** 工厂名称 */
  gcmc: string;
  /** 物料名称 */
  materialName: string;
  /** 操作人 */
  opUser: null | string;
  /** 数量 */
  number: number;
  /** 单位 */
  unit: null | string;
  /** 设备类型名称 */
  equipTypeName: string;
  /** SAP 工单流水号 */
  sapWorkOrderSerial: string;
  /** 班次名称 */
  classTypeName: string;
  /** 创建时间 */
  createDate: string;
  /** 采购日期 */
  purshDate: string;
  /** 入库时间 */
  enterDate: string;
}

/**
 * 根据大车投入记录ID查询标签打印内容
 * @param packingRecordId 大车投入列表的记录ID
 * @returns 标签打印内容
 * @since 2026-12-03 16:20:00
 */
export function getPrintContent(
  packingRecordId: string,
): Promise<PackagingPrintContent[]> {
  return requestClient.get<PackagingPrintContent[]>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/getPrintContent?${qs.stringify({ packingRecordId })}`,
  );
}

/**
 * 测量记录列表查询（重量测量列表）
 * @param params 查询参数
 * @param params.pageNum 页码
 * @param params.pageSize 每页展示条数
 * @param params.startTime 开始时间
 * @param params.endTime 结束时间
 * @param params.workSheetCode 工单号
 * @param params.produceLine 子产线编码
 * @param params.weight 重量
 * @returns 分页测量记录（results 记录数组、total 总数；记录含 id 测量记录ID、worksheetCode 工单号、lineCode 子产线编码、lineName 子产线名称、productName 产品名称、measureValue 测量值、measureTime 测量时间、unit 单位、handleDate 处理日期）
 * @since 2026-09-04
 */
export function queryMeasureRecordList(params: {
  endTime?: string;
  pageNum: number;
  pageSize: number;
  produceLine?: string;
  startTime?: string;
  weight?: number;
  workSheetCode?: string;
}) {
  return requestClient.get(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/human/packing/queryMeasureRecordList?${qs.stringify(params)}`,
  );
}

/**
 * 设备台账详情
 */
export interface EquipmentLedgerInfo {
  /** 主键ID */
  id?: number;
  /** 设备编码 */
  equipmentCode?: string;
  /** 设备名称 */
  equipmentName?: string;
  /** 型号 */
  model?: string;
  /** 位置 */
  location?: string;
  /** 使用部门 */
  useDepartmentName?: string;
}

/**
 * 根据设备编号查询设备台账详情
 * @param code 设备编码
 * @returns 设备台账详情
 * @since 2026-08-11
 */
export function queryScadaEquipLedgerByCode(code: string) {
  return requestClient.get<EquipmentLedgerInfo>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/equipment/equipmentLedger/selectByCode?code=${code}`,
  );
}
