import { requestClient } from '#/api/request';

/** 线边仓任务标签明细 */
export interface LinehouseTaskDetail {
  /** 明细主键 */
  id: number;
  /** 所属任务主键 */
  taskId: number;
  /** 标签编号 */
  labelCode: string;
  /** 物料编号 */
  materialCode: string;
  /** 物料名称 */
  materialName: string;
  /** 计划数量 */
  todoNumber: number;
  /** 完成数量 */
  finishNumber: number;
  /** 明细状态：-1=待执行，1=执行中，2=已完成 */
  state: number;
}

/** 线边仓任务 */
export interface LinehouseTask {
  /** 任务主键 */
  id: number;
  /** 任务单号 */
  taskCode: string;
  /** 任务类型：-1=下架，1=上架 */
  taskType: number;
  /** 任务子类型：0=常规，1=合单，2=截料，3=调拨回仓 */
  taskSubType?: number;
  /** 合单任务来源任务ID列表，为空表示非合单任务 */
  mergeFromIds?: null | number[];
  /** 来源单号，可为空 */
  fromCode: string;
  /** 任务状态：-1=待领取，1=执行中，2=已完成 */
  taskState: number;
  /** 创建时间 */
  createTime: string;
  /** 修改时间，可能为空 */
  modifyTime: string;
  /** 任务领取/操作人，未领取时为空 */
  taskOpUser: string;
  /** 标签明细 */
  details: LinehouseTaskDetail[];
}

/** 分页查询结果 */
export interface LinehouseTaskPageResult {
  /** 当前页任务列表 */
  results: LinehouseTask[];
  /** 总记录数 */
  total: number;
  /** 当前页记录数 */
  count: number;
}

/** 分页查询参数 */
export interface LinehouseTaskQuery {
  /** 页码，从 1 开始 */
  pageNum: number;
  /** 每页条数 */
  pageSize: number;
  /** 任务单号，模糊查询 */
  taskCode?: string;
  /** 任务类型：-1 下架，1 上架 */
  taskType?: number;
  /** 任务子类型：0 常规，1 合单，2 截料，3 调拨回仓 */
  taskSubType?: number;
  /** 来源单号，模糊查询 */
  formCode?: string;
  /** 任务状态：-1 待领取，1 执行中，2 已完成 */
  taskState?: number;
  /** 标签编号，明细条件 */
  labelCode?: string;
  /** 物料编号，明细条件 */
  materialCode?: string;
  /** 创建开始日期，yyyy-MM-dd */
  createTimeStart?: string;
  /** 创建结束日期，yyyy-MM-dd */
  createTimeEnd?: string;
}

/** 电子料架在架标签 */
export interface LinehouseAvailableLabel {
  /** 条码编号 */
  labelCode: string;
  /** 材料编号 */
  materialCode: string;
  /** 材料名称 */
  materialName: string;
  /** 单位 */
  unit: string;
  /** 标签包装数量 */
  packageNumber: number;
  /** 任务占用数量：未执行下架任务的计划数量合计 */
  taskOccupiedNumber: number;
  /** 可用数量：max(包装数量 - 任务占用数量, 0) */
  availableNumber: number;
}

/** 在架标签分页查询结果 */
export interface LinehouseAvailableLabelPageResult {
  /** 当前页标签列表 */
  results: LinehouseAvailableLabel[];
  /** 总记录数 */
  total: number;
  /** 当前页记录数 */
  count: number;
}

/** 在架标签查询参数 */
export interface LinehouseAvailableLabelQuery {
  /** 页码，从 1 开始 */
  pageNum: number;
  /** 每页条数 */
  pageSize: number;
  /** 条码编号，模糊查询 */
  labelCode?: string;
  /** 材料编号，模糊查询 */
  materialCode?: string;
}

/** 任务标签入参 */
export interface LinehouseTaskLabel {
  /** 标签编号 */
  labelCode: string;
  /** 计划数量，不填时后端取标签包装数量 */
  number?: number;
}

/** 新增参数 */
export interface LinehouseTaskSaveParams {
  /** 任务类型：-1 下架，1 上架 */
  taskType: number;
  /** 任务子类型：0 常规（默认），2 截料，3 调拨回仓 */
  taskSubType?: number;
  /** 来源单号，常规任务必填，截料/调拨回仓任务必须为空 */
  formCode?: string;
  /** 标签清单，至少一条 */
  labels: LinehouseTaskLabel[];
}

/** 修改参数 */
export interface LinehouseTaskUpdateParams {
  /** 任务主键 */
  id: number;
  /** 任务类型：-1 下架，1 上架 */
  taskType: number;
  /** 来源单号，可为空 */
  formCode?: string;
  /** 标签清单，至少一条 */
  labels: LinehouseTaskLabel[];
}

/**
 * 分页查询线边仓任务
 * 支持任务单号、来源单号模糊查询，任务类型/子类型/状态、标签编号、物料编号及创建日期区间筛选
 * @param params 查询条件与分页参数
 * @since 2026-10-21 10:00:00
 */
export function queryLinehouseTaskList(params: LinehouseTaskQuery) {
  return requestClient.get<LinehouseTaskPageResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/search`,
    { params },
  );
}

/**
 * 查询线边仓任务详情（含标签明细）
 * @param id 任务主键
 * @since 2026-10-21 10:00:00
 */
export function queryLinehouseTaskDetail(id: number | string) {
  return requestClient.get<LinehouseTask>(
    `${
      import.meta.env.VITE_GLOB_MES_MAIN
    }/wms/linehouseTask/detail/${id}`,
  );
}

/**
 * 分页查询电子料架在架标签
 * 下架任务的标签选择弹窗专用，每个标签只取最新且在架的包装记录，
 * 任务占用数量与可用数量由后端计算，前端仅展示
 * @param params 查询条件与分页参数
 * @since 2026-10-28 10:00:00
 */
export function queryAvailableLabels(params: LinehouseAvailableLabelQuery) {
  return requestClient.get<LinehouseAvailableLabelPageResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/availableLabels`,
    { params },
  );
}

/**
 * 新增线边仓任务
 * 入参含任务子类型：常规任务来源单号必填，截料/调拨回仓任务来源单号必须为空
 * @param data 任务类型、任务子类型、来源单号与标签清单
 * @returns 生成的任务单号
 * @since 2026-10-21 10:00:00
 */
export function createLinehouseTask(data: LinehouseTaskSaveParams) {
  return requestClient.post<string>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/createManualTask`,
    data,
  );
}

/**
 * 修改未执行的线边仓任务
 * 写操作不返回业务数据，成功后前端重新查询
 * @param data 任务主键、任务类型、来源单号与标签清单
 * @since 2026-10-21 10:00:00
 */
export function updateLinehouseTask(data: LinehouseTaskUpdateParams) {
  return requestClient.put<null>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/update`,
    data,
  );
}

/**
 * 删除未执行的线边仓任务
 * 仅允许删除未领取、明细未执行的任务，业务校验失败时后端返回 code=500
 * 注意：合单任务（task_sub_type=1）不允许删除，需走解除合单接口
 * @param id 任务主键
 * @since 2026-10-21 10:00:00
 */
export function deleteLinehouseTask(id: number | string) {
  return requestClient.delete<null>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/delete/${id}`,
  );
}

// ==================== 合单模块 ====================

/** 合单候选查询参数 */
export interface LinehouseMergeCandidatesQuery {
  /** 页码，从 1 开始 */
  pageNum?: number;
  /** 每页条数 */
  pageSize?: number;
  /** 料号 */
  materialCode?: string;
  /** 来源单号（申请编号/发料单号，模糊匹配，即原型"申请单号"） */
  formCode?: string;
  /** 计划号 */
  planCode?: string;
}

/** 合单预检结果 */
export interface LinehouseMergeCheckResult {
  /** 预检通过的任务ID */
  passed: number[];
  /** 因超出可用量被剔除的任务ID */
  removed: number[];
  /** 可用量缺口，无缺口时为空 */
  gap: null | number;
}

/** 合单执行结果 */
export interface LinehouseMergeResult {
  /** 新合单任务编号 */
  taskCode: string;
  /** 新任务来源单号（apply_code 逗号拼接） */
  fromCode: string;
}

/**
 * 合单候选查询（M-N1）
 * 同料号待执行常规下架任务候选：state=-1、task_sub_type=0（合单不可再合），
 * 已绑定领料单明细标签的整单排除，出参与任务清单查询基本一致（含每单可用量/需求量）
 * @param params 分页与筛选参数
 * @since 2026-11-27 10:00:00
 */
export function queryMergeCandidates(params: LinehouseMergeCandidatesQuery) {
  return requestClient.get<LinehouseTaskPageResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/mergeCandidates`,
    { params },
  );
}

/**
 * 合单预检（M-N2）
 * 按料号用现状可用量逐单累计需求量，超出的整单剔除并返回缺口；
 * 校验失败时后端返回 code=500，data 为具体错误提示
 * @param ids 勾选的任务单ID集合
 * @since 2026-11-27 10:00:00
 */
export function mergeCheckTask(ids: number[]) {
  return requestClient.post<LinehouseMergeCheckResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/mergeCheck`,
    ids,
  );
}

/**
 * 合单执行（M-N3）
 * 生成合单任务：新任务来源单号逗号拼接、明细按料号聚合，原任务置为已合并(state=9)；
 * 校验失败时后端返回 code=500，data 为具体错误提示
 * @param ids 勾选的任务单ID集合
 * @returns 新合单任务编号与来源单号
 * @since 2026-11-27 10:00:00
 */
export function mergeTasks(ids: number[]) {
  return requestClient.post<LinehouseMergeResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/merge`,
    ids,
  );
}

/**
 * 解除合单
 * 仅允许未执行的合单任务（task_sub_type=1 且明细/绑定行均未开始），
 * 事务内还原成员任务明细并删除合单任务；页面清零重建后需重新走合单流程
 * @param id 合单任务主键
 * @since 2026-11-27 10:00:00
 */
export function unmergeLinehouseTask(id: number | string) {
  return requestClient.post<null>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/wms/linehouseTask/unmerge/${id}`,
  );
}
