// eslint-disable-next-line n/no-extraneous-import
import qs from 'qs';

import { requestClient } from '#/api/request';

/** 下架/上架任务明细（1:N 绑定后明细行不再持有单值标签） */
export interface LinehouseTaskDetail {
  /** 任务明细ID */
  id: number;
  /** 所属任务ID */
  taskId: number;
  /** 旧版单值标签；新方案明细行不写，看绑定记录 */
  labelCode?: null | string;
  /** 料号 */
  materialCode: string;
  /** 料名 */
  materialName: string;
  /** 计划（待完成）数量 */
  todoNumber: number;
  /** 已完成数量 */
  finishNumber: number;
  /** -1 未执行 / 1 部分完成 / 2 完成 */
  state: -1 | 1 | 2;
  /** 任务号 */
  taskCode: string;
  /** 来源单号 */
  formCode: string;
  /** 已绑定标签量合计（1:N 绑定汇总） */
  boundNumber: number;
  /** 1=车间线边仓料架(可领) 2=产线锁定线边仓 3=已出库无库存 4=已下发待上架 0=未知 */
  labelLocationType: 0 | 1 | 2 | 3 | 4;
  /** 绑定标签当前位置（储位码或工作站编码） */
  currentStorageCode?: null | string;
  /** 绑定标签当前所在库区/工作站名称 */
  currentWareAreaName?: null | string;
  /** 可选标签清单（listToDoTask：FIFO 候选；listExecuteTask：已分配标签） */
  candidateLabels:
    | LinehouseLabelAssigned[]
    | LinehouseLabelCandidate[];
}

/** 下架任务明细的可选标签（备料员选盘用，只做呈现不锁定） */
export interface LinehouseLabelCandidate {
  /** 标签编号 */
  labelCode: string;
  /** 料号 */
  materialCode: string;
  /** 料名 */
  materialName: string;
  /** 标签包装数量 */
  packageNumber: number;
  /** 标签库存 */
  storeNumber: number;
  /** 可用量 = store_number − 已绑定未完成量（截负为 0） */
  availableNumber: number;
  /** 已分配数量；有值时该标签已锁定，分配量不可修改 */
  labelTodoNumber?: null | number;
  /** 储位号 */
  storageCode: string;
  /** 库区名称 */
  wareAreaName?: null | string;
  /** 1=所在库区不可领，标签不可选且分配量/领用类型不可改 */
  areaAvailable?: number;
  /** 1=在架可领 2=有库存但不在架(产线/在途) 3=无库存(仅标签记录) */
  positionType: 1 | 2 | 3;
  /** 标签创建时间，FIFO 末级 */
  createTime: string;
  /** 生产日期，特殊料 FIFO 第一优先级 */
  produceDate?: null | string;
  /** 第一次入库时间，一般料 FIFO 依据 / 特殊料第二优先级 */
  firstEnterTime: string;
  /** 第一次上架时间，特殊料第三优先级 */
  firstShelfTime?: null | string;
  /** 是否关键品质物料，决定 FIFO 规则 */
  specialFlag: boolean;
}

/** 任务明细已分配的标签（绑定记录，继承候选标签字段并额外带分配/领取信息） */
export interface LinehouseLabelAssigned {
  /** 绑定记录ID */
  id: number;
  /** 下架任务明细ID */
  taskDetailId: number;
  /** 下架任务ID */
  taskId: number;
  /** 标签编号（截料复刻时为复刻标签） */
  labelCode: string;
  /** 截料复刻时的实物原标签编号，非截料为 null */
  originLabelCode?: null | string;
  /** 领用类型 1=线边仓料盘 2=产线原标签 3=截料复刻 */
  applyType: 1 | 2 | 3;
  /** 绑定时所属计划号/工单号 */
  planCode: string;
  /** 标签包装数量 */
  packageNumber: number;
  /** 标签当前库存 */
  storeNumber: number;
  /** 本标签剩余待领取量 = label_todo_number − label_finish_number */
  availableNumber: number;
  /** 本标签分配数量 */
  labelTodoNumber: number;
  /** 本标签已领取数量 */
  labelFinishNumber: number;
  /** 本标签剩余待领取数量（同 availableNumber） */
  remainNumber: number;
  /** 绑定时的储位号（产线线边仓为工作站编号） */
  storageCode: string;
  /** 绑定时的库区名称（产线线边仓为工作站名称） */
  wareAreaName?: null | string;
  /** 绑定时的位置类型 1=线边仓料架 2=产线线边仓 */
  positionType: 1 | 2;
  /** 同 positionType（保留绑定表字段名） */
  labelLocationType: 1 | 2;
  /** 货架号，产线线边仓为 null */
  rqCode?: null | string;
  /** 执行状态 -1=未执行 1=执行完成 */
  finishFlag: -1 | 1;
  /** 料号 */
  materialCode: string;
  /** 料名 */
  materialName: string;
  /** 标签创建时间 */
  createTime: string;
  /** 生产日期（关键品质物料参考） */
  produceDate?: null | string;
  /** 第一次入库时间 */
  firstEnterTime: string;
  /** 第一次上架时间 */
  firstShelfTime?: null | string;
  /** 是否关键品质物料 */
  specialFlag: boolean;
  /** 绑定时间 */
  bindTime: string;
  /** 绑定人 */
  createUser: string;
}

/** 备料员选盘确认入参（标签绑定下架任务明细） */
export interface LinehouseLabelBindParams {
  /** 下架任务明细ID */
  taskDetailId: number;
  /** 标签编号；截料复刻(applyType=3)时可不传，由服务端复刻生成 */
  labelCode?: null | string;
  /** 截料复刻(applyType=3)时必填：对应的实物原标签编号（库存占用算在它上面） */
  originLabelCode?: null | string;
  /** 领用类型 1=线边仓料盘 2=产线原标签 3=截料复刻；缺省 1 */
  applyType?: 1 | 2 | 3;
  /** 本次分配数量，必须 > 0；截料复刻必须 < 原标签包装数量 */
  number: number;
  /** 所属储位号/工作站编号 */
  storageCode?: null | string;
  /** 所属库区名称/工作站名称 */
  wareAreaName?: null | string;
  /** 位置类型 1=线边仓料架 2=产线线边仓 */
  labelLocationType?: 1 | 2 | null;
  /** 货架号 */
  rqCode?: null | string;
  /** 计划号；不传时由服务端按任务来源单号反查 */
  planCode?: null | string;
}

/** 标签绑定结果 */
export interface LinehouseLabelBindResult {
  /** 下架任务明细ID */
  taskDetailId: number;
  /** 绑定标签编号（截料复刻时为复刻标签） */
  labelCode: string;
  /** 截料复刻时的实物原标签编号，其它为 null */
  originLabelCode?: null | string;
  /** 归属计划号（未传时反查结果） */
  planCode: string;
  /** 本次绑定（分配）数量 */
  number: number;
}

/** PDA 标签上下架/取货入参 */
export interface LabelEnoutParams {
  /** 单据明细ID */
  formDetailId?: number;
  /** 储位号 */
  storageCode?: string;
  /** 料号 */
  materialCode?: string;
  /** 工单号/来源单据号 */
  formCode?: string;
  /** 货架号 */
  containerCode?: string;
  /** 动作类型 1=放入 -1=取出 */
  opType?: -1 | 1;
  /** 智能货架作业标记 1=智能 -1=一般 */
  opZnFlag?: -1 | 1;
  /** 楼层编码 1=7#4F 2=7#3F 3=3#3F */
  lcCode: 1 | 2 | 3;
  /** 标签码 */
  labelCode?: string;
  /** 批量标签信息列表 */
  labelCodes?: null | Record<string, any>[];
}

/** 上下架校验标签返回 */
export interface LinehouseLabelCheckResult {
  /** 标签ID */
  id: number;
  /** 标签编号 */
  labelCode: string;
  /** 料号 */
  materialCode: string;
  /** 标签包装数量 */
  packageNumber: number;
  /** 标签当前库存 */
  storeNumber: number;
}

/** 按来源单号带出的上下架明细 */
export interface LinehouseFormDetail {
  /** 标签编号；下架取分配记录(截料复刻为复刻标签)，未分配/上架明细可能为 null */
  labelCode?: null | string;
  /** 标签批次号 */
  batchCode?: string;
  /** 料号 */
  materialCode: string;
  /** 料名 */
  materialName: string;
  /** 生产厂家 */
  manufacturerName?: string;
  /** 数量；下架为该标签分配量(label_todo_number)，其余为空 */
  number?: null | number;
  /** 下架取绑定状态：1=已领取 / -1=未领取；未分配明细按取货记录判定 */
  finishFlag: -1 | 1;
  /** 取货位置/当前储位（产线线边仓为工作站编号） */
  currentStorageCode?: null | string;
  /** 库区名称（产线线边仓为工作站名称） */
  currentWareAreaName?: null | string;
  /** 位置类型 1=车间线边仓料架(可领) 2=产线锁定线边仓 3=已出库无库存 4=已下发待上架 0=未知 */
  labelLocationType: 0 | 1 | 2 | 3 | 4;
}

/** 任务明细查询参数（listToDoTask / listExecuteTask 共用） */
export interface LinehouseTaskQuery {
  /** 动作类型：-1 下架 / 1 上架 */
  opType: -1 | 1;
  /** 来源单据号（工单号/领料单号/调拨单号）；调拨单以 DB 开头 */
  formCode: string;
}

/**
 * 获取任务单列表（含可选标签清单）
 * 备料员按工单/领料单号领取任务；opType=-1 且明细有剩余需求量时
 * 附带 candidateLabels 可选标签清单（FIFO 排序 + 额外多给 4 盘，窗口最多 20 盘）
 * @param params 动作类型与来源单据号
 * @since 2026-11-05 10:00:00
 */
export function queryLinehouseToDoTaskList(params: LinehouseTaskQuery) {
  return requestClient.get<LinehouseTaskDetail[]>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/listToDoTask?${qs.stringify(
      params,
    )}`,
  );
}

/**
 * 获取待执行任务列表（标签为已分配结果）
 * 明细范围与 listToDoTask 一致，区别只在 candidateLabels 返回该明细
 * 已分配的标签绑定记录（未执行的排在前面），未分配标签的明细返回空数组
 * @param params 动作类型与来源单据号
 * @since 2026-11-05 10:00:00
 */
export function queryLinehouseExecuteTaskList(params: LinehouseTaskQuery) {
  return requestClient.get<LinehouseTaskDetail[]>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/listExecuteTask?${qs.stringify(
      params,
    )}`,
  );
}

/**
 * 备料员选盘确认：标签绑定下架任务明细
 * 把选中的标签 1:N 绑定到下架任务明细，事务内逐条校验（可用量、需求量、
 * 重复绑定、截料数量等），任一条失败整体回滚
 * @param data 绑定清单，至少一条
 * @since 2026-11-05 10:00:00
 */
export function bindLinehouseTaskLabels(data: LinehouseLabelBindParams[]) {
  return requestClient.post<LinehouseLabelBindResult[]>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/bindTaskLabels`,
    data,
  );
}

/**
 * 根据领料单获取对应的线边仓上下架明细
 * 按来源单号（工单/领料单/调拨单）带出任务明细清单，单号支持“主单号-序号”形式；
 * 下架明细按分配记录展开为一标签一行，含分配数量与绑定状态
 * @param formCode 来源单据号
 * @since 2026-11-05 10:00:00
 */
export function queryLinehouseDetailsByFormCode(formCode: string) {
  return requestClient.get<LinehouseFormDetail[]>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/getByformCode?${qs.stringify(
      { formCode },
    )}`,
  );
}

/**
 * 上下架校验标签
 * 扫码校验：调拨单标签必须是对应调拨明细且未在货架上（上架）；
 * 其它单据必须命中该单据下该标签的未完成绑定记录（下架）
 * @param params 来源单据号、标签编号与储位号
 * @since 2026-11-05 10:00:00
 */
export function checkLinehouseLabelCode(params: {
  formCode: string;
  labelCode: string;
  storageCode: string;
}) {
  return requestClient.get<LinehouseLabelCheckResult>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/checkLabelCode?${qs.stringify(
      params,
    )}`,
  );
}

/**
 * 标签上架（PDA 把标签放入货架）
 * 写上架流水/上架任务完成、更新储位与标签状态；opType=1 放入 / -1 取出
 * @param data 上架入参
 * @since 2026-11-05 10:00:00
 */
export function insertLinehouseLabel(data: LabelEnoutParams) {
  return requestClient.post<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/insert`,
    data,
  );
}

/**
 * 货架取货（下架执行）
 * PDA 从货架取走标签，写取货/出库流水，完成数量按标签包装数量整包累加；
 * 标签无对应绑定记录时由后端回退旧版流程
 * @param data 取货入参
 * @since 2026-11-05 10:00:00
 */
export function getOutLinehouseLabel(data: LabelEnoutParams) {
  return requestClient.post<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/getOutLabel`,
    data,
  );
}

/**
 * 下架亮灯提示
 * 按单据+储位点亮对应货架格位，提示取货位置
 * @param params 来源单据号与储位号
 * @since 2026-11-05 10:00:00
 */
export function linehouseOutLight(params: { formCode: string; storageCode: string }) {
  return requestClient.get<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/getOutLight?${qs.stringify(
      params,
    )}`,
  );
}

/**
 * 上架亮灯提示
 * 按单据+储位点亮对应货架格位，提示上架位置
 * @param params 来源单据号与储位号
 * @since 2026-11-05 10:00:00
 */
export function linehouseInLight(params: { formCode: string; storageCode: string }) {
  return requestClient.get<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/getInLight?${qs.stringify(
      params,
    )}`,
  );
}

/**
 * 获取数据信息（电子料架回调）
 * 接收智能货架硬件推送的 JSON 报文（原样字符串透传，服务端内部解析），
 * 一般由料架网关调用，前端通常无需对接
 * @param data 料架原始 JSON 报文字符串
 * @since 2026-11-05 10:00:00
 */
export function receiveLinehouseShelfChange(data: string) {
  return requestClient.post<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/receiveChange`,
    data,
  );
}

/**
 * 手动关闭电子料架连接事务清除
 * 清除 Redis 中该储位保留的货架连接事务记录
 * @param storageCode 储位号
 * @since 2026-11-05 10:00:00
 */
export function closeLinehouseShelfLink(storageCode: string) {
  return requestClient.get<null>(
    `${import.meta.env.VITE_GLOB_MES_WMS}/wms/linehouse/enout/closeLink?${qs.stringify({
      storageCode,
    })}`,
  );
}
