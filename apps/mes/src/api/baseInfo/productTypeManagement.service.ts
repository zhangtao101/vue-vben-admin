// eslint-disable-next-line n/no-extraneous-import
import qs from 'qs';

import { requestClient } from '#/api/request';

/** 产品类型分页结果 */
export interface ProductClassPageResult {
  total: number;
  list: ProductClassItem[];
  pageNum: number;
  pageSize: number;
}

/** 产品类型分页查询参数 */
export interface ProductClassSearchParams {
  pageNum?: number;
  pageSize?: number;
  /** 产品类型编号 */
  productClassCode?: string;
  /** 产品类型名称 */
  productClassName?: string;
}

/** 产品类型 */
export interface ProductClassItem {
  id: number;
  /** 产品类型编号 */
  productClassCode: string;
  /** 产品类型名称 */
  productClassName: string;
  /** 特征 */
  remark: string;
}

/** 关联产品 */
export interface ProductClassProductItem {
  id: number;
  /** 产品类别 id */
  classId: number;
  /** 产品 id */
  productId: number;
  /** 产品编号 */
  productCode: string;
  /** 产品名称 */
  productName: string;
}

/** 增加关联产品参数 */
export interface SaveProductParams {
  /** 产品类别 id */
  classId: number;
  productList: {
    /** 产品编号 */
    productCode: string;
    /** 产品 id */
    productId: number;
    /** 产品名称 */
    productName: string;
  }[];
}

/** 新增/修改产品类型参数 */
export interface ProductClassParams {
  /** id（修改时必填） */
  id?: number;
  /** 产品类型编号 */
  productClassCode: string;
  /** 产品类型名称 */
  productClassName: string;
  /** 特征 */
  remark: string;
}

// ========== 产品类型 ==========

/**
 * 分页查询产品类型
 * @param params 查询参数：pageNum、pageSize、productClassCode 产品类型编号、productClassName 产品类型名称
 * @returns 产品类型分页数据（total / list）
 */
export function searchProductClass(params: ProductClassSearchParams) {
  return requestClient.get<ProductClassPageResult>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/search?${qs.stringify(params)}`,
  );
}

/**
 * 新增产品类型
 * @param params 产品类型参数：productClassCode 编号、productClassName 名称、remark 特征
 */
export function addProductClass(params: ProductClassParams) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/add`,
    params,
  );
}

/**
 * 修改产品类型
 * @param params 产品类型参数：id、productClassCode 编号、productClassName 名称、remark 特征
 */
export function updateProductClass(params: ProductClassParams & { id: number }) {
  return requestClient.put(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/update`,
    params,
  );
}

/**
 * 删除产品类型
 * @param id 产品类型 id
 */
export function deleteProductClass(id: number | string) {
  return requestClient.delete(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/delete/${id}`,
  );
}

// ========== 关联产品 ==========

/**
 * 查询产品类型下关联的所有产品
 * @param classId 产品类别 id
 * @returns 关联产品列表
 */
export function getProductListByClassId(classId: number | string) {
  return requestClient.get<ProductClassProductItem[]>(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/product/list/${classId}`,
  );
}

/**
 * 增加产品（保存产品类型关联的产品）
 * @param params 参数：classId 产品类别 id、productList 产品列表（productCode/productId/productName）
 */
export function saveProductClassProducts(params: SaveProductParams) {
  return requestClient.post(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/product/save`,
    params,
  );
}

/**
 * 删除产品
 * @param ids 待删除的关联产品 id 列表
 */
export function deleteProductClassProducts(ids: (number | string)[]) {
  return requestClient.delete(
    `${import.meta.env.VITE_GLOB_MES_MAIN}/productClass/product/delete`,
    { data: ids },
  );
}
