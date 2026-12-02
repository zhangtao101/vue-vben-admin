import { defineOverridesPreferences } from '@vben/preferences';

/**
 * @description 项目配置文件
 * 只需要覆盖项目中的一部分配置，不需要的配置不用覆盖，会自动使用默认配置
 * !!! 更改配置后请清空缓存，否则可能不生效
 */
export const overridesPreferences = defineOverridesPreferences({
  // overrides
  app: {
    // accessMode: 'backend',
    name: import.meta.env.VITE_APP_TITLE,
    layout: 'mixed-nav',
    defaultHomePath: '/workFlow/productionOperation',
    preferencesButtonPosition: 'header',
    locale: 'ko-KR',
  },
  sidebar: {
    autoActivateChild: false,
    collapsedShowTitle: true,
    fixedButton: false,
    width: 250,
  },
  theme: {
    mode: 'light',
    builtinType: 'custom',
    colorPrimary: 'hsl(179 90% 39%)',
    semiDarkHeader: false,
    radius: '0.75',
  },
  copyright: {
    companyName: '',
    companySiteLink: '',
    date: '',
    enable: false,
    icp: '',
    icpLink: '',
  },
  widget: {
    lockScreen: false,
    notification: false,
  },
  logo: {
    enable: true,
    source: '/logo.png',
  },
  tabbar: {
    enable: true, // 开启多标签页（必填）
    keepAlive: true, // 全局开启keepAlive缓存能力
  },
});
