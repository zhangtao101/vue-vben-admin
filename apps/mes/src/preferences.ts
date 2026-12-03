import { defineOverridesPreferences } from '@vben/preferences';

/**
 * @description 项目配置文件
 * 只需要覆盖项目中的一部分配置，不需要的配置不用覆盖，会自动使用默认配置
 * !!! 更改配置后请清空缓存，否则可能不生效
 */
export const overridesPreferences = defineOverridesPreferences({
  // overrides
  app: {
    // backend  后端控制路由, frontend(默认,可不填) 由前端控制路由
    accessMode: 'backend',
    name: import.meta.env.VITE_APP_TITLE,
    defaultHomePath: '/dashboard/welcome',
    watermark: false,
    watermarkContent: '',
    locale: 'ko-KR'
  },
  theme: {
    mode: 'light',
  },
  logo: {
    source: '/logo.png',
  },
  copyright: {
    companyName: '',
    companySiteLink: '',
    date: '',
    enable: false,
    icp: '',
    icpLink: '',
  },
  sidebar: {
    collapsedButton: false,
    fixedButton: false,
  },
  tabbar: {
    enable: true, // 开启多标签页（必填）
    keepAlive: true, // 全局开启keepAlive缓存能力
  },
});
