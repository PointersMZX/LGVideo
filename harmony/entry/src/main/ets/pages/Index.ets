import { webview } from '@kit.ArkWeb';
import { http } from '@kit.NetworkKit';
import { common } from '@kit.AbilityKit';
import { BusinessError } from '@kit.BasicServicesKit';

/**
 * 甘露影视 鸿蒙壳：ArkWeb 加载打包进 rawfile 的静态前端（desktop/ 原样同步）。
 * javaScriptOnDocumentStart 在页面脚本执行前注入平台标识与版本号——
 * harmony-bridge.js 据此接管 window.voidAPI（localStorage 持久层 + 原生代理）。
 * 原生代理（__lgvNative）：
 *   fetchText(url) —— 跨域拉取远程 MCX 密钥文件（ArkWeb 页面 origin 为 null，直接 fetch 会被 CORS 拦截）
 *   openUrl(url)   —— 用系统浏览器打开解析地址/外链
 */

const LGV_VERSION = '1.2.1';

class LgvBridge {
  private context: common.UIAbilityContext;

  constructor(context: common.UIAbilityContext) {
    this.context = context;
  }

  // 跨域 GET（无 CORS 限制）；失败抛错由 JS 侧捕获
  async fetchText(url: string): Promise<string> {
    const client = http.createHttp();
    const options: http.HttpRequestOptions = {
      method: http.RequestMethod.GET,
      readTimeout: 10000,
      connectTimeout: 10000
    } as http.HttpRequestOptions;
    try {
      const res: http.HttpResponse = await client.request(url, options);
      if (res.responseCode < 200 || res.responseCode >= 300) {
        throw new Error(`HTTP ${res.responseCode}`);
      }
      return typeof res.result === 'string' ? res.result : '';
    } catch (err) {
      const e = err as BusinessError;
      console.error(`LGV_NATIVE_ERR code=${e?.code} msg=${e?.message ?? String(err)}`);
      throw new Error(`net_code=${e?.code} msg=${e?.message ?? String(err)}`);
    } finally {
      client.destroy();
    }
  }

  // 系统浏览器打开外链
  openUrl(url: string): void {
    try {
      this.context.openLink(url).catch((err: BusinessError) => {
        console.error(`LGV_OPEN_URL_ERR code=${err?.code} msg=${err?.message}`);
      });
    } catch (err) {
      console.error(`LGV_OPEN_URL_ERR ${String(err)}`);
    }
  }
}

@Entry
@Component
struct Index {
  controller: webview.WebviewController = new webview.WebviewController();
  private bridge: LgvBridge | null = null;
  @State injectScript: ScriptItem[] = [
    {
      script: "window.__lgvHarmony = true; window.__lgvVersion = '" + LGV_VERSION + "'; ",
      scriptRules: ['*']
    }
  ];

  build() {
    Column() {
      Web({ src: $rawfile('www/index.html'), controller: this.controller })
        .javaScriptAccess(true)
        .javaScriptOnDocumentStart(this.injectScript)
        .onControllerAttached(() => {
          // proxy 注册后必须 refresh 才生效（否则 JS 侧报 non-injected object）
          const bridge = this.bridge ?? new LgvBridge(getContext(this) as common.UIAbilityContext);
          this.bridge = bridge;
          this.controller.registerJavaScriptProxy(bridge, '__lgvNative', ['fetchText', 'openUrl']);
          this.controller.refresh();
        })
        .domStorageAccess(true)
        .databaseAccess(true)
        .fileAccess(true)
        .onlineImageAccess(true)
        .zoomAccess(false)
        .width('100%')
        .height('100%')
        .backgroundColor('#000000')
    }
    .width('100%')
    .height('100%')
  }
}
