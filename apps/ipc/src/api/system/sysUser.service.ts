/**
 * [INPUT]: 依赖 qs 序列化查询参数，依赖 requestClient 调用 MES 用户服务
 * [OUTPUT]: 对外提供系统用户查询函数及用户实体、查询参数、分页结果类型
 * [POS]: IPC API 的 system 模块，供用户选择抽屉查询系统用户
 * [PROTOCOL]: 变更时更新此头部，然后检查 CLAUDE.md
 * [TIME]: 2026-12-03 13:58:25
 */
// eslint-disable-next-line n/no-extraneous-import
import qs from 'qs';

import { requestClient } from '#/api/request';

/**
 * 系统用户选择实体
 */
export interface SysUserItem {
  /** 用户描述 */
  discription?: string;
  /** 是否启用：1 启用 */
  isEnable?: number;
  /** 关联人员 */
  perName?: string;
  /** 角色名称 */
  roleNames?: string | string[];
  /** 用户编码 */
  userCode?: string;
  /** 用户名 */
  userName?: string;
  /** 工号 */
  workNumber?: string;
}

/**
 * 系统用户查询参数
 */
export interface SysUserQueryParams {
  /** 每页条数 */
  pageSize?: number;
  /** 页码 */
  pageNum?: number;
  /** 关联人员 */
  perName?: string;
  /** 用户名 */
  userName?: string;
}

/**
 * 系统用户分页查询结果
 */
export interface SysUserListResult {
  /** 用户列表 */
  list: SysUserItem[];
  /** 总条数 */
  total: number;
}

/**
 * 查询系统用户列表
 * @param params 查询参数
 * @param params.pageNum 页码
 * @param params.pageSize 每页条数
 * @param params.userName 用户名
 * @param params.perName 关联人员
 * @returns 用户列表分页结果
 * @throws 不主动抛出异常，请求失败由 requestClient 拦截器统一处理
 * @since 2026-12-03 13:58:25
 */
export function listSysUser(
  params: SysUserQueryParams,
): Promise<SysUserListResult> {
  return requestClient.get<SysUserListResult>(
    `${import.meta.env.VITE_GLOB_MES_USER}/sys/user/listUser?${qs.stringify(params)}`,
  );
}
