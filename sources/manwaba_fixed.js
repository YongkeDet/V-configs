/**
 * 漫蛙：图片解密、分类与搜索优化版（2026-12-31）
 * 基于 venera-app/venera-configs 的 manwaba.js 1.0.3。
 * 图片加密格式参考 AXmishell 在 PR #314 的提交：
 * https://github.com/venera-app/venera-configs/pull/314
 * commit: 5a6ee5fe9cce7da56d310768d5c7c37e3d71aeff
 *
 * 导入：漫画源 -> 使用配置文件 -> 选择本文件。
 * 导入后，从“漫蛙”搜索并打开漫画。
 * 使用独立 key，旧收藏和阅读历史仍关联原来的漫蛙源。
 * GitHub 托管版：可从配置内的 url 获取后续更新。
 * 1.0.6：分类直连当前域名；使用 dart:io 保留 POST 并处理 301/302/307/308。
 * 1.0.7：搜索输入处理、无结果时回退关键词、相关性排序、去重和分页兼容。
 * 1.0.8：移除已失效/污染域名 mwuu.cc 与重定向域名 manwaxu.cc，改用当前直连线路；
 *        支持从官方发布页（mwmw.cc / manwami.cc）动态发现线路并自动容灾切换；
 *        修复章节接口 image_source 参数与多页章节拉取，统一重写失效图床并新增线路/图床设置。
 * 1.0.9：名称简化为“漫蛙”。
 * 1.0.10：修复 get settings() 内调用 loadSetting 引发的递归卡死 Bug；
 *         移除失效图床 tu.mhttu.cc（HTTP 525）并自动迁移旧配置，新增 onLoadFailed 多图床自动容灾；
 *         更新当前直连 200 API 线路（优先解析 manwami.cc），支持 GET 301/302 跟随；
 *         补全「后宫」分类路由、按真实 total 计算分类页数，并补充章节图片分页补全逻辑。
 * 1.0.11：修复搜索漫画后封面/章节图大量 404 问题——mwtusi.cc 仅缓存少量热门图导致大多数搜索图 404，
 *         将其加入剔除列表并自动迁移旧配置，默认切换至全量覆盖图床 tu.mwzu.cc（并保留直连线路1/2/3容灾），
 *         同步置顶最新直连 200 线路 www.mwli.cc。
 */
class ManWaBa extends ComicSource {
  // Note: The fields which are marked as [Optional] should be removed if not used

  // name of the source
  name = "漫蛙";

  // unique id of the source
  key = "manwaba_imagefix";

  version = "1.0.11";

  minAppVersion = "1.4.0";

  // 从个人仓库更新，保留修复源的 key。
  url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/manwaba_fixed.js";

  static BROWSER_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

  // 官方永久页 / 走失页，用于动态获取最新可用线路。
  static PERMANENT_PAGE = "https://mwmw.cc/";
  static LOST_PAGE = "https://manwami.cc/";

  // 2026-12-31 实测直连返回 200 的可用线路。
  static FALLBACK_DOMAINS = [
    "www.mwli.cc",
    "www.mwde.cc",
    "www.manwadx.cc",
    "www.mwpi.cc",
    "www.manwawz.cc",
    "manwayy.cc",
    "manwabc.cc",
    "manwabd.cc",
    "www.manwabt.cc",
    "manwahh.cc",
  ];

  // 已知 DNS 污染或仅 301 跳转的旧域名，自动过滤/迁移。
  static DEAD_DOMAINS = [
    "mwuu.cc",
    "manwaxu.cc",
    "manwadz.cc",
    "manwaze.cc",
    "manwazi.cc",
    "manwacs.cc",
    "manwamm.cc",
    "manwabb.cc",
    "mwmwbu.cc",
    "mwmwff.cc",
    "manwarr.cc",
    "manwauu.cc",
    "www.manwacx.cc",
    "manwacx.cc",
  ];

  // 2026-12-31 实测全量覆盖（含搜索/冷门/老旧漫画）且解密正常的图床线路。
  static FALLBACK_IMAGE_HOSTS = [
    { name: "默认图床", url: "https://tu.mwzu.cc" },
    { name: "直连线路1", url: "https://52.128.238.250:5367" },
    { name: "直连线路2", url: "https://38.147.106.154:8088" },
    { name: "直连线路3", url: "https://38.246.114.12:8067" },
  ];

  // 已知失效（525 SSL 错误）或仅缓存极少数热门图（大量 404）的图床，自动过滤/迁移。
  static DEAD_IMAGE_HOSTS = [
    "https://tu.mhttu.cc",
    "https://mwtusi.cc",
  ];

  static discoveredDomains = null;
  static discoveredImageRoutes = null;
  static domainFailScores = {};
  static activeDomain = null;
  static lastSelectedLine = null;

  get domains() {
    return ManWaBa.discoveredDomains && ManWaBa.discoveredDomains.length
      ? ManWaBa.discoveredDomains
      : ManWaBa.FALLBACK_DOMAINS;
  }

  readSavedSetting(key) {
    try {
      if (typeof this.loadData === "function") {
        const raw = this.loadData(`setting_${key}`);
        if (raw !== undefined && raw !== null && String(raw).trim() !== "") {
          return String(raw).trim();
        }
      }
    } catch (_) {}
    return "";
  }

  get preferredDomain() {
    let selected = this.readSavedSetting("line");
    if (!selected) {
      try {
        selected = String(this.loadSetting("line") || "").trim();
      } catch (_) {
        selected = "";
      }
    }
    selected = selected.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
    if (!selected || ManWaBa.DEAD_DOMAINS.includes(selected)) {
      selected = this.domains[0];
    }
    if (ManWaBa.lastSelectedLine !== null && ManWaBa.lastSelectedLine !== selected) {
      ManWaBa.activeDomain = null;
      ManWaBa.domainFailScores[selected] = 0;
    }
    ManWaBa.lastSelectedLine = selected;
    return selected;
  }

  get baseUrl() {
    const preferred = this.preferredDomain;
    return `https://${ManWaBa.activeDomain || preferred}`;
  }

  get api() {
    return `${this.baseUrl}/api`;
  }

  get categoryApi() {
    return `${this.baseUrl}/api`;
  }

  get imageBase() {
    let selected = this.readSavedSetting("imageLine");
    if (!selected) {
      try {
        selected = String(this.loadSetting("imageLine") || "").trim();
      } catch (_) {
        selected = "";
      }
    }
    selected = selected.replace(/\/+$/, "");
    if (!/^https?:\/\/.+/.test(selected) || ManWaBa.DEAD_IMAGE_HOSTS.includes(selected.toLowerCase())) {
      return ManWaBa.FALLBACK_IMAGE_HOSTS[0].url;
    }
    return selected;
  }

  getCandidateImageHosts() {
    const hosts = [];
    const add = (url) => {
      const u = String(url || "").trim().replace(/\/+$/, "");
      if (!/^https?:\/\/.+/.test(u)) return;
      if (ManWaBa.DEAD_IMAGE_HOSTS.includes(u.toLowerCase())) return;
      if (!hosts.includes(u)) hosts.push(u);
    };
    add(this.imageBase);
    for (const r of ManWaBa.FALLBACK_IMAGE_HOSTS) add(r.url);
    if (ManWaBa.discoveredImageRoutes && ManWaBa.discoveredImageRoutes.length) {
      for (const r of ManWaBa.discoveredImageRoutes) add(r && r.url);
    }
    return hosts;
  }

  get settings() {
    // 注意：此处严禁调用 this.loadSetting()，否则在 Venera 未保存自定义值时会回读
    // this.settings[key].default，引发无限递归卡死；仅安全读取 loadData('setting_*')。
    const lineOpts = this.domains.map((host) => ({ value: host, text: host }));
    const curLine = this.readSavedSetting("line").replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
    if (curLine && !ManWaBa.DEAD_DOMAINS.includes(curLine) && !lineOpts.some((o) => o.value === curLine)) {
      lineOpts.unshift({ value: curLine, text: curLine });
    }

    const imgRoutes = [];
    const seenImg = new Set();
    const addImgRoute = (r) => {
      const u = String((r && r.url) || "").trim().replace(/\/+$/, "");
      if (!u || ManWaBa.DEAD_IMAGE_HOSTS.includes(u.toLowerCase()) || seenImg.has(u)) return;
      seenImg.add(u);
      imgRoutes.push({ name: (r && r.name) || "", url: u });
    };
    for (const r of ManWaBa.FALLBACK_IMAGE_HOSTS) addImgRoute(r);
    if (ManWaBa.discoveredImageRoutes && ManWaBa.discoveredImageRoutes.length) {
      for (const r of ManWaBa.discoveredImageRoutes) addImgRoute(r);
    }
    const imgOpts = imgRoutes.map((r) => ({
      value: r.url,
      text: `${r.name ? r.name + " " : ""}${r.url.replace(/^https?:\/\//i, "")}`,
    }));
    const curImg = this.readSavedSetting("imageLine").replace(/\/+$/, "");
    if (
      curImg &&
      /^https?:\/\/.+/.test(curImg) &&
      !ManWaBa.DEAD_IMAGE_HOSTS.includes(curImg.toLowerCase()) &&
      !imgOpts.some((o) => o.value === curImg)
    ) {
      imgOpts.unshift({
        value: curImg,
        text: curImg.replace(/^https?:\/\//i, ""),
      });
    }

    return {
      line: {
        title: "API线路",
        type: "select",
        options: lineOpts,
        default: ManWaBa.FALLBACK_DOMAINS[0],
      },
      imageLine: {
        title: "图床线路",
        type: "select",
        options: imgOpts,
        default: ManWaBa.FALLBACK_IMAGE_HOSTS[0].url,
      },
      refreshDomains: {
        title: "刷新可用线路",
        type: "callback",
        buttonText: "刷新",
        callback: () => this.refreshDomains(true),
      },
    };
  }

  normalizeDomain(value) {
    if (typeof value !== "string") return null;
    const host = value.trim().replace(/^https?:\/\//i, "").replace(/[/?#].*$/, "").toLowerCase();
    if (!host || !/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(host)) return null;
    return host;
  }

  getDomainFromUrl(url) {
    const match = /^https?:\/\/([^/?#]+)/i.exec(String(url || ""));
    return match ? match[1].toLowerCase() : null;
  }

  replaceUrlDomain(url, domain) {
    return String(url).replace(/^https?:\/\/[^/?#]+/i, `https://${domain}`);
  }

  getCandidateDomains(preferredDomain) {
    const ordered = [];
    const add = (value) => {
      const host = this.normalizeDomain(value);
      if (host && !ManWaBa.DEAD_DOMAINS.includes(host) && !ordered.includes(host)) {
        ordered.push(host);
      }
    };
    add(preferredDomain);
    add(ManWaBa.activeDomain);
    add(this.preferredDomain);
    for (const d of this.domains) add(d);
    for (const d of ManWaBa.FALLBACK_DOMAINS) add(d);

    return ordered
      .map((domain, idx) => ({
        domain,
        idx,
        score: ManWaBa.domainFailScores[domain] ?? 0,
      }))
      .sort((a, b) => a.score - b.score || a.idx - b.idx)
      .map((item) => item.domain);
  }

  recordDomainFailure(domain, penalty = 3) {
    if (!domain) return;
    ManWaBa.domainFailScores[domain] = (ManWaBa.domainFailScores[domain] ?? 0) + penalty;
    if (ManWaBa.activeDomain === domain) {
      ManWaBa.activeDomain = null;
    }
  }

  recordDomainSuccess(domain) {
    if (!domain) return;
    ManWaBa.domainFailScores[domain] = 0;
    ManWaBa.activeDomain = domain;
  }

  decodeBase64Ascii(str) {
    const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/=";
    let out = "";
    let bc = 0;
    let bs = 0;
    str = String(str || "").replace(/=+$/, "");
    for (let i = 0; i < str.length; i++) {
      const buffer = chars.indexOf(str.charAt(i));
      if (buffer === -1) continue;
      bs = bc % 4 ? bs * 64 + buffer : buffer;
      if (bc++ % 4) {
        out += String.fromCharCode(255 & (bs >> ((-2 * bc) & 6)));
      }
    }
    return out;
  }

  async refreshDomains(showMessage = false) {
    const found = [];
    const addHost = (raw) => {
      const host = this.normalizeDomain(raw);
      if (host && !ManWaBa.DEAD_DOMAINS.includes(host) && !found.includes(host)) {
        found.push(host);
      }
    };

    // 1. 优先解析走失发布页 manwami.cc（均为实测直连 200 线路）
    try {
      const res = await Network.sendRequest("GET", ManWaBa.LOST_PAGE, {
        "User-Agent": ManWaBa.BROWSER_UA,
        "cache-time": "no",
      });
      if (res && res.status === 200 && res.body) {
        const html = String(res.body);
        const linkRe = /<a\s+([^>]*)>/gi;
        let m;
        while ((m = linkRe.exec(html))) {
          if (!/testable/i.test(m[1])) continue;
          const hm = m[1].match(/href="(https?:\/\/[^"]+)"/i);
          if (hm) addHost(hm[1]);
        }
      }
    } catch (_) {}

    // 2. 补充解析官方永久地址页 mwmw.cc
    try {
      const res = await Network.sendRequest("GET", ManWaBa.PERMANENT_PAGE, {
        "User-Agent": ManWaBa.BROWSER_UA,
        "cache-time": "no",
      });
      if (res && res.status === 200 && res.body) {
        const m = String(res.body).match(/const\s+e\s*=\s*\[([\s\S]*?)\]\.map/);
        if (m) {
          const items = m[1].match(/"([A-Za-z0-9+/=]+)"/g) || [];
          for (const q of items) {
            addHost(this.decodeBase64Ascii(q.slice(1, -1)));
          }
        }
      }
    } catch (_) {}

    if (found.length > 0) {
      ManWaBa.discoveredDomains = found;
      ManWaBa.domainFailScores = {};
      ManWaBa.activeDomain = null;
      if (showMessage && typeof UI !== "undefined" && UI.showMessage) {
        UI.showMessage(`已更新 ${found.length} 条可用线路，首选：${found[0]}`);
      }
    } else if (showMessage && typeof UI !== "undefined" && UI.showMessage) {
      UI.showMessage(`线路刷新失败，继续使用内置线路：${ManWaBa.FALLBACK_DOMAINS[0]}`);
    }

    // 同步探测最新 IMAGE_ROUTES（过滤已知失效图床，失败不影响主流程）
    try {
      const res = await this.requestWithFailover("GET", `${this.baseUrl}/`, {
        headers: { "User-Agent": ManWaBa.BROWSER_UA },
        expectJson: false,
      });
      const m = String(res.body || "").match(/IMAGE_ROUTES\s*=\s*(\[[\s\S]*?\])\s*;/);
      if (m) {
        const arr = JSON.parse(m[1]);
        const routes = [];
        const seen = new Set();
        for (const item of arr) {
          const u = String((item && item.Url) || "").trim().replace(/\/+$/, "");
          if (u && !ManWaBa.DEAD_IMAGE_HOSTS.includes(u.toLowerCase()) && !seen.has(u)) {
            seen.add(u);
            routes.push({ name: (item && item.Name) || "线路", url: u });
          }
        }
        if (routes.length > 0) {
          ManWaBa.discoveredImageRoutes = routes;
        }
      }
    } catch (_) {}

    return this.domains;
  }

  async requestWithFailover(
    method,
    url,
    { params, headers, payload, expectJson = true, validator = null } = {}
  ) {
    let requestUrl = url;
    if (params) {
      const paramsStr = Object.keys(params)
        .filter((key) => params[key] !== undefined && params[key] !== null)
        .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join("&");
      if (paramsStr) {
        requestUrl += `${requestUrl.includes("?") ? "&" : "?"}${paramsStr}`;
      }
    }

    const baseHeaders = {
      "User-Agent": ManWaBa.BROWSER_UA,
      ...(expectJson ? { Accept: "application/json" } : {}),
      ...(headers || {}),
    };
    if (payload !== undefined && !baseHeaders["Content-Type"] && !baseHeaders["content-type"]) {
      baseHeaders["Content-Type"] = "application/json";
    }

    const preferred = this.getDomainFromUrl(requestUrl);
    const candidates = preferred ? this.getCandidateDomains(preferred) : [null];
    let lastError = "Network error";

    for (const domain of candidates) {
      let targetUrl = domain ? this.replaceUrlDomain(requestUrl, domain) : requestUrl;
      let activeHost = domain;
      const reqHeaders = { ...baseHeaders };
      if (domain && !reqHeaders.Referer && !reqHeaders.referer) {
        reqHeaders.Referer = `https://${domain}/`;
      }

      let res;
      try {
        res = await Network.sendRequest(method, targetUrl, reqHeaders, payload);
        // 兼容站点域名轮换产生的 301/302/307/308 跳转
        for (let redirects = 0; redirects < 3 && res && [301, 302, 307, 308].includes(res.status); redirects++) {
          const responseHeaders = res.headers || {};
          const locationKey = Object.keys(responseHeaders).find(
            (key) => key.toLowerCase() === "location"
          );
          const location = locationKey && responseHeaders[locationKey];
          if (!location) break;
          targetUrl = this.resolveCategoryRedirect(targetUrl, String(location));
          const nextHost = this.getDomainFromUrl(targetUrl);
          if (nextHost) {
            activeHost = nextHost;
            reqHeaders.Referer = `https://${nextHost}/`;
          }
          res = await Network.sendRequest(method, targetUrl, reqHeaders, payload);
        }
      } catch (error) {
        this.recordDomainFailure(domain, 4);
        lastError = error;
        continue;
      }

      if (!res || res.status !== 200) {
        const status = res ? res.status : "unknown";
        this.recordDomainFailure(domain, 3);
        lastError = `Invalid status code: ${status}`;
        continue;
      }

      if (expectJson) {
        let json;
        try {
          json = JSON.parse(res.body);
        } catch (error) {
          this.recordDomainFailure(domain, 4);
          lastError = "漫蛙返回的数据格式异常";
          continue;
        }
        if (validator && !validator(json)) {
          this.recordDomainFailure(domain, 3);
          lastError = "漫蛙返回的数据内容异常";
          continue;
        }
        this.recordDomainSuccess(activeHost || domain);
        return json;
      }

      this.recordDomainSuccess(activeHost || domain);
      return res;
    }

    throw lastError;
  }

  // 只识别明确的图片文件头，避免把错误页面或密文当成图片。
  isImageData(bytes) {
    const matches = (offset, signature) =>
      bytes.length >= offset + signature.length &&
      signature.every((value, index) => bytes[offset + index] === value);
    return (
      matches(0, [0xff, 0xd8, 0xff]) ||
      matches(0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]) ||
      (matches(0, [0x52, 0x49, 0x46, 0x46]) &&
        matches(8, [0x57, 0x45, 0x42, 0x50])) ||
      matches(0, [0x47, 0x49, 0x46, 0x38, 0x37, 0x61]) ||
      matches(0, [0x47, 0x49, 0x46, 0x38, 0x39, 0x61])
    );
  }

  decodeImageResponse(buffer) {
    // 兼容 ArrayBuffer 和带 byteOffset 的 TypedArray。
    const bytes = ArrayBuffer.isView(buffer)
      ? new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength)
      : new Uint8Array(buffer);
    if (this.isImageData(bytes)) {
      return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    }

    let prefix = "";
    for (let i = 0; i < Math.min(bytes.length, 128); i++) {
      prefix += String.fromCharCode(bytes[i]);
    }
    if (/^\s*(?:<!doctype\s+html|<html\b|<head\b|<body\b|<\?xml\b|<Error\b|\{\s*"(?:error|code|message)"\s*:)/i.test(prefix)) {
      throw new Error("漫蛙图片服务器返回了错误页或验证页，请检查网络并重试。");
    }

    // CDN 格式：16 字节 IV + AES-256-CBC 密文，使用 PKCS#7 填充。
    if (bytes.length < 32 || (bytes.length - 16) % 16 !== 0) {
      throw new Error("漫蛙图片数据长度异常，可能是下载不完整或服务器返回了错误内容。");
    }
    let decrypted;
    try {
      decrypted = new Uint8Array(Convert.decryptAesCbc(
        bytes.slice(16).buffer,
        Convert.encodeUtf8("0B6666A0-BB59-1381-B746-a0E4C9AC"),
        bytes.slice(0, 16).buffer
      ));
    } catch (error) {
      throw new Error("漫蛙图片解密失败，请检查 Venera 版本或更新此配置。");
    }

    // Venera 的 Convert.decryptAesCbc 不会自动移除填充。
    // 必须校验全部填充字节，不能只按最后一个字节盲目裁剪。
    const padding = decrypted[decrypted.length - 1];
    if (!(padding >= 1 && padding <= 16 && padding <= decrypted.length)) {
      throw new Error("漫蛙图片解密校验失败，数据可能损坏或网站已更换加密方式。");
    }
    for (let i = decrypted.length - padding; i < decrypted.length; i++) {
      if (decrypted[i] !== padding) {
        throw new Error("漫蛙图片解密校验失败，数据可能损坏或网站已更换加密方式。");
      }
    }
    const image = decrypted.slice(0, decrypted.length - padding);
    if (!this.isImageData(image)) {
      throw new Error("漫蛙图片解密后格式无效，网站可能已更换加密方式，请更新此配置。");
    }
    return image.buffer;
  }

  rewriteImageUrl(url, hostOverride = null) {
    const targetHost = String(hostOverride || this.imageBase).replace(/\/+$/, "");
    let requestUrl = String(url || "").trim();
    if (!requestUrl) return requestUrl;
    if (requestUrl.startsWith("//")) {
      requestUrl = "https:" + requestUrl;
    } else if (requestUrl.startsWith("/")) {
      requestUrl = `${targetHost}${requestUrl}`;
    }
    // 漫蛙 API 封面与部分章节可能返回超时/502/525/404 节点，
    // 统一将 /en_images/ 路径重写为当前选定的全量覆盖稳定图床（默认 https://tu.mwzu.cc）。
    const enImgMatch = /^https?:\/\/[^/?#]+(\/en_images\/.*)$/i.exec(requestUrl);
    if (enImgMatch) {
      return `${targetHost}${enImgMatch[1]}`;
    }
    return requestUrl;
  }

  buildImageCandidates(url) {
    const raw = String(url || "").trim();
    if (!raw) return [raw];
    const normalized = raw.startsWith("//")
      ? `https:${raw}`
      : raw.startsWith("/")
        ? `${this.imageBase}${raw}`
        : raw;
    const enImgMatch = /^https?:\/\/[^/?#]+(\/en_images\/.*)$/i.exec(normalized);
    if (!enImgMatch) {
      return [normalized];
    }
    const path = enImgMatch[1];
    const list = [];
    for (const host of this.getCandidateImageHosts()) {
      const candidate = `${host}${path}`;
      if (!list.includes(candidate)) list.push(candidate);
    }
    // 若原始地址不在黑名单中，作为兜底候选项保留
    const origOrigin = normalized.slice(0, normalized.length - path.length).toLowerCase();
    if (!ManWaBa.DEAD_IMAGE_HOSTS.includes(origOrigin) && !list.includes(normalized)) {
      list.push(normalized);
    }
    return list;
  }

  imageLoadingConfig(url, candidateIndex = 0, precomputedCandidates = null, allowFailover = true) {
    const candidates = precomputedCandidates || this.buildImageCandidates(url);
    const requestUrl = candidates[candidateIndex] || this.rewriteImageUrl(url);
    const config = {
      url: requestUrl,
      headers: {
        "User-Agent": ManWaBa.BROWSER_UA,
        Referer: `${this.baseUrl}/`,
      },
      // 保持同步，兼容 Venera 的正文及封面图片回调。
      onResponse: (buffer) => this.decodeImageResponse(buffer),
    };
    if (allowFailover && candidateIndex + 1 < candidates.length) {
      config.onLoadFailed = () =>
        this.imageLoadingConfig(url, candidateIndex + 1, candidates, true);
    }
    return config;
  }

  // 支持多线路容灾，并使用 dart:io 保留 POST 301/302/307/308 请求体跟随。
  async fetchCategoryJson(path, payload) {
    const candidates = this.getCandidateDomains(this.preferredDomain);
    let lastError = "漫蛙分类请求失败";

    for (const domain of candidates) {
      let url = `https://${domain}/api${path}`;
      const headers = {
        Accept: "application/json",
        "Content-Type": "application/json",
        "User-Agent": ManWaBa.BROWSER_UA,
        Referer: `https://${domain}/`,
        http_client: "dart:io",
      };
      try {
        for (let redirects = 0; redirects <= 5; redirects++) {
          const res = await Network.sendRequest("POST", url, headers, payload);
          if ([301, 302, 307, 308].includes(res.status)) {
            const responseHeaders = res.headers || {};
            const locationKey = Object.keys(responseHeaders).find(
              (key) => key.toLowerCase() === "location"
            );
            const location = locationKey && responseHeaders[locationKey];
            if (!location || redirects === 5) {
              throw new Error("漫蛙分类域名跳转失败，HTTP " + res.status);
            }
            url = this.resolveCategoryRedirect(url, String(location));
            continue;
          }
          if (res.status !== 200) {
            throw new Error(
              "漫蛙分类请求失败：HTTP " + res.status + "，POST " + url +
              "，body: " + String(res.body || "").slice(0, 200)
            );
          }
          const json = JSON.parse(res.body);
          if (!json || !json.data || !Array.isArray(json.data.list)) {
            throw new Error("漫蛙分类返回的数据格式异常");
          }
          this.recordDomainSuccess(this.getDomainFromUrl(url) || domain);
          return json;
        }
      } catch (error) {
        this.recordDomainFailure(domain, 3);
        lastError = error;
      }
    }

    throw lastError;
  }

  resolveCategoryRedirect(currentUrl, location) {
    location = location.trim();
    let target;
    if (/^https:\/\//i.test(location)) {
      target = location;
    } else if (location.startsWith("//")) {
      target = "https:" + location;
    } else {
      // 不依赖 Venera JS 环境未提供的浏览器 URL 类。
      const base = /^(https:\/\/[^/?#]+)([^?#]*)/i.exec(currentUrl);
      if (!base || /^[a-z][a-z0-9+.-]*:/i.test(location)) {
        throw new Error("漫蛙分类返回了无效的跳转地址。");
      }
      if (location.startsWith("/")) {
        target = base[1] + location;
      } else if (location.startsWith("?")) {
        target = base[1] + base[2] + location;
      } else {
        const directory = base[2].slice(0, base[2].lastIndexOf("/") + 1);
        target = base[1] + directory + location;
      }
    }
    const parts = /^(https:\/\/[^/?#]+)([^?#]*)(\?[^#]*)?(?:#.*)?$/i.exec(target);
    if (!parts || /[\s\\@]/.test(parts[1])) {
      throw new Error("漫蛙分类返回了无效的跳转地址。");
    }
    const path = [];
    for (const segment of parts[2].split("/")) {
      if (segment === "..") path.pop();
      else if (segment !== ".") path.push(segment);
    }
    return parts[1] + path.join("/") + (parts[3] || "");
  }

  cleanSearchKeyword(value) {
    let text = String(value == null ? "" : value);
    if (typeof text.normalize === "function") text = text.normalize("NFKC");
    return text.replace(/[\u200b-\u200d\ufeff]/g, "").replace(/\s+/g, " ").trim();
  }

  searchTitleKey(value) {
    return this.cleanSearchKeyword(value).toLowerCase()
      .replace(/[\s《》〈〉「」『』【】\[\]()（）:：,，.。!！?？·•・_\-—–'"“”‘’]/g, "");
  }

  searchBaseTitle(value) {
    return this.cleanSearchKeyword(value)
      .replace(/\s*[（(【\[]\s*(?:完整版|完结版|完結版|台版|臺版|无删减版?|無刪減版?|全彩版|全集)\s*[）)】\]]\s*$/i, "")
      .replace(/\s+(?:完整版|完结版|完結版|台版|臺版|无删减版?|無刪減版?|全彩版|全集)\s*$/i, "").trim();
  }

  searchQueries(keyword) {
    const original = this.cleanSearchKeyword(keyword);
    if (!original) return [];
    const unquoted = original.replace(/[《》〈〉「」『』]/g, "").trim();
    const base = this.searchBaseTitle(unquoted);
    // 仅在前一个关键词没有结果时尝试下一个；保留正常的外文单词间空格。
    const compact = /[\u3400-\u9fff]/.test(base) ? base.replace(/\s+/g, "") : base;
    return [...new Set([original, unquoted, base, compact].filter(Boolean))];
  }

  async fetchSearchPage(keyword, page, preferredApi, pageSize = 50) {
    const preferredDomain = preferredApi ? this.getDomainFromUrl(preferredApi) : this.preferredDomain;
    const candidates = this.getCandidateDomains(preferredDomain);
    let lastError;
    for (const domain of candidates) {
      const api = `https://${domain}/api`;
      const origin = `https://${domain}`;
      for (const size of pageSize > 20 ? [pageSize, 20] : [pageSize]) {
        try {
          const json = await this.fetchJsonSingle(api + "/search", {
            params: { keyword, type: "mh", page, pageSize: size },
            headers: {
              "User-Agent": ManWaBa.BROWSER_UA,
              Referer: origin + "/search",
            },
          });
          const data = json && json.data;
          if (!data || !Array.isArray(data.list)) {
            throw new Error("漫蛙搜索返回的数据格式异常，请更新配置。");
          }
          this.recordDomainSuccess(domain);
          const pagination = data.pagination || json.pagination || {};
          const rawTotal = data.total != null ? data.total : pagination.total;
          let total = rawTotal != null && Number.isFinite(Number(rawTotal)) && Number(rawTotal) >= 0
            ? Number(rawTotal) : null;
          if (total === 0 && data.list.length) total = null;
          const reportedSize = Number(pagination.pageSize || pagination.page_size || data.pageSize || data.page_size);
          return {
            api,
            list: data.list,
            total,
            requestedSize: size,
            pageSize: Number.isInteger(reportedSize) && reportedSize > 0 && reportedSize <= 500 ? reportedSize : null,
          };
        } catch (error) {
          lastError = error;
          // 若站点拒绝较大的分页参数，使用原配置的 20 条重试。
          if (size > 20 && /Invalid status code: (?:400|413|422)\b/.test(String(error))) continue;
          this.recordDomainFailure(domain, 3);
          break;
        }
      }
    }
    throw new Error("漫蛙搜索请求失败，请检查网络或稍后重试。" + String(lastError || "").slice(0, 180));
  }

  parseSearchResults(items, keyword) {
    const exact = this.searchTitleKey(keyword);
    const base = this.searchTitleKey(this.searchBaseTitle(
      this.cleanSearchKeyword(keyword).replace(/[《》〈〉「」『』]/g, "")
    ));
    const seen = new Set();
    const comics = [];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const rawId = item.id != null ? item.id : item.comicId != null ? item.comicId : item.comic_id;
      const urlId = typeof item.url === "string" && item.url.match(/\/comic\/([^/?#]+)/);
      const id = typeof rawId === "string" || typeof rawId === "number" ? String(rawId) : urlId ? urlId[1] : "";
      const titleValue = item.title || item.name || "";
      const title = typeof titleValue === "string" ? titleValue.trim() : "";
      if (!id || !title || seen.has(id)) continue;
      seen.add(id);
      const tags = Array.isArray(item.tags) ? item.tags : String(item.tags || "").split(/[,，]/);
      const comic = new Comic({
        id, title,
        subTitle: item.author || "",
        cover: item.cover || item.pic || "",
        tags: tags.map((tag) => String(typeof tag === "object" && tag ? tag.name || tag.label || "" : tag == null ? "" : tag).trim()).filter(Boolean),
        description: item.description || item.intro || "",
        status: item.status == 0 ? "连载中" : item.status == 1 ? "已完结" : undefined,
      });
      const key = this.searchTitleKey(title);
      const titleBase = this.searchTitleKey(this.searchBaseTitle(title));
      const score = key === exact ? 0 : titleBase === base ? 1
        : base && key.startsWith(base) ? 2 : base && key.includes(base) ? 3 : 4;
      comics.push({ comic, score, index: comics.length });
    }
    if (items.length && !comics.length) {
      throw new Error("漫蛙搜索结果缺少漫画编号或名称，请更新配置。");
    }
    comics.sort((a, b) => a.score - b.score || a.index - b.index);
    return comics.map((item) => item.comic);
  }

  async searchComics(keyword, page) {
    const queries = this.searchQueries(keyword);
    if (!queries.length) return { comics: [], maxPage: 1 };
    page = Math.max(1, Math.floor(Number(page) || 1));
    if (!this._searchSessions) this._searchSessions = new Map();
    const key = queries[0];
    let session = this._searchSessions.get(key);
    if (session && session.expires <= Date.now()) {
      this._searchSessions.delete(key);
      session = null;
    }
    if (!session) {
      let first;
      let selected = queries[0];
      for (const query of queries) {
        first = await this.fetchSearchPage(query, 1);
        selected = query;
        if (first.list.length) break;
      }
      // 部分站点限制最多 20 条，不能按请求的 50 条直接计算页数。
      const pageSize = first.pageSize || (first.list.length && (first.total == null || first.total > first.list.length)
        ? Math.min(first.requestedSize, first.list.length) : first.requestedSize);
      session = {
        query: selected,
        api: first.api,
        pageSize,
        expires: Date.now() + (first.list.length ? 5 * 60 * 1000 : 30 * 1000),
        pages: new Map([[1, first]]),
      };
      this._searchSessions.set(key, session);
      while (this._searchSessions.size > 6) this._searchSessions.delete(this._searchSessions.keys().next().value);
    }
    let data = session.pages.get(page);
    if (!data) {
      data = await this.fetchSearchPage(session.query, page, session.api, session.pageSize);
      session.api = data.api;
      session.pages.set(page, data);
      while (session.pages.size > 5) session.pages.delete(session.pages.keys().next().value);
    }
    const maxPage = data.total != null
      ? Math.max(1, page, Math.ceil(data.total / session.pageSize))
      : data.list.length >= session.pageSize ? page + 1 : page;
    return { comics: this.parseSearchResults(data.list, key), maxPage };
  }

  async fetchJsonSingle(url, { method = "GET", params, headers, payload } = {}) {
    if (params) {
      const paramsStr = Object.keys(params)
        .filter((key) => params[key] !== undefined && params[key] !== null)
        .map((key) => `${encodeURIComponent(key)}=${encodeURIComponent(params[key])}`)
        .join("&");
      if (paramsStr) {
        url += `${url.includes("?") ? "&" : "?"}${paramsStr}`;
      }
    }
    const h = {
      Accept: "application/json",
      "User-Agent": ManWaBa.BROWSER_UA,
      ...(headers || {}),
    };
    if (payload !== undefined && !h["Content-Type"] && !h["content-type"]) {
      h["Content-Type"] = "application/json";
    }
    const res = await Network.sendRequest(method, url, h, payload);
    if (!res || res.status !== 200) {
      throw `Invalid status code: ${res ? res.status : "unknown"}, body: ${res ? String(res.body || "").slice(0, 200) : ""}`;
    }
    return JSON.parse(res.body);
  }

  init() {
    this.fetchJson = async (
      url,
      { method = "GET", params, headers, payload, validator } = {}
    ) => {
      return this.requestWithFailover(method, url, {
        params,
        headers,
        payload,
        expectJson: true,
        validator,
      });
    };
    this.logger = {
      error: (msg) => {
        log("error", this.name, msg);
      },
      info: (msg) => {
        log("info", this.name, msg);
      },
      warn: (msg) => {
        log("warning", this.name, msg);
      },
    };

    // 后台刷新最新可用线路与图床（不阻塞启动）。
    this.refreshDomains(false).catch(() => {});
  }

  // explore page list
  explore = [
    {
      // title of the page.
      // title is used to identify the page, it should be unique
      title: this.name,

      /// multiPartPage or multiPageComicList or mixed
      type: "singlePageWithMultiPart",

      /**
       * load function
       * @param page {number | null} - page number, null for `singlePageWithMultiPart` type
       * @returns {{}}
       * - for `multiPartPage` type, return [{title: string, comics: Comic[], viewMore: PageJumpTarget}]
       * - for `multiPageComicList` type, for each page(1-based), return {comics: Comic[], maxPage: number}
       * - for `mixed` type, use param `page` as index. for each index(0-based), return {data: [], maxPage: number?}, data is an array contains Comic[] or {title: string, comics: Comic[], viewMore: string?}
       */
      load: async (page) => {
        let params = {
          page: 1,
          pageSize: 6,
          type: "",
          flag: false,
        };
        const url = `${this.api}/home`;
        const data = await this.fetchJson(url, {
          params,
          validator: (json) => json && json.data && Array.isArray(json.data.comicList),
        }).then((res) => res.data);
        let magnaList = {
          热门: data.comicList || [],
          最新完整版: data.gufengList || [],
          最新更新: data.xuanhuanList || [],
          热门收藏: data.xiaoyuanList || [],
        };
        function parseComic(comic) {
          return new Comic({
            id: comic.id.toString(),
            title: comic.title || "",
            subTitle: comic.author || "",
            cover: comic.pic || "",
            tags: String(comic.tags || "").split(",").filter(Boolean),
          });
        }
        let result = {};
        for (let key in magnaList) {
          result[key] = magnaList[key].map(parseComic);
        }
        return result;
      },
    },
  ];

  // categories
  category = {
    /// title of the category page, used to identify the page, it should be unique
    title: this.name,
    parts: [
      {
        // title of the part
        name: "类型",

        // fixed or random or dynamic
        // if random, need to provide `randomNumber` field, which indicates the number of comics to display at the same time
        // if dynamic, need to provide `loader` field, which indicates the function to load comics
        type: "fixed",

        // Remove this if type is dynamic
        categories: [
          "全部",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "其他",
          "搞笑",
          "少男",
          "战斗",
          "重生",
          "逆袭",
          "爆笑",
          "少年",
          "后宫",
          "系统",
          "BL",
          "韩漫",
          "完整版",
          "19r",
          "台版",
        ],

        itemType: "category",
        categoryParams: [
          "",
          "热血",
          "玄幻",
          "恋爱",
          "冒险",
          "古风",
          "都市",
          "穿越",
          "奇幻",
          "其他",
          "搞笑",
          "少男",
          "战斗",
          "重生",
          "逆袭",
          "爆笑",
          "少年",
          "后宫",
          "系统",
          "BL",
          "韩漫",
          "完整版",
          "19r",
          "台版",
        ],
      },
    ],
    // enable ranking page
    enableRankingPage: false,
  };

  /// category comic loading related
  categoryComics = {
    /**
     * load comics of a category
     * @param category {string} - category name
     * @param param {string?} - category param
     * @param options {string[]} - options from optionList
     * @param page {number} - page number
     * @returns {Promise<{comics: Comic[], maxPage: number}>}
     */
    load: async (category, param, options, page) => {
      let pathMap = {
        "": "/cate",
        "热血": "/cate/hotblooded",
        "玄幻": "/cate/xuanhuan",
        "恋爱": "/cate/romance",
        "冒险": "/cate/adventure",
        "古风": "/cate/historical",
        "都市": "/cate/urban",
        "穿越": "/cate/transmigration",
        "奇幻": "/cate/fantasy",
        "搞笑": "/cate/comedy",
        "少男": "/cate/shounen",
        "战斗": "/cate/action",
        "重生": "/cate/rebirth",
        "逆袭": "/cate/counterattack",
        "爆笑": "/cate/hilarious",
        "少年": "/cate/youth",
        "后宫": "/cate/harem",
        "系统": "/cate/system",
        "BL": "/cate/bl",
        "韩漫": "/cate/manhwa",
        "完整版": "/cate/fullversion",
        "19r": "/cate/19plus",
        "台版": "/cate/taiwanver",
      };
      let path = pathMap[param] || "/cate";
      let payload = JSON.stringify({
        page: {
          page: page,
          pageSize: 10,
        },
        category: "comic",
        sort: parseInt(options[2]),
        comic: {
          status: parseInt(options[0] == "2" ? -1 : options[0]),
          day: parseInt(options[1]),
          tag: param,
        },
        video: {
          year: 0,
          typeId: 0,
          typeId1: 0,
          area: "",
          lang: "",
          status: -1,
          day: 0,
        },
        novel: {
          status: -1,
          day: 0,
          sortId: 0,
        },
      });

      let cateRes = await this.fetchCategoryJson(path, payload);
      let data = cateRes.data.list;
      let total = Number(cateRes.data.total);
      let maxPage = Number.isFinite(total) && total > 0
        ? Math.max(1, Math.ceil(total / 10))
        : 100;

      function parseComic(comic) {
        return new Comic({
          id: comic.url ? comic.url.split("/").pop() : String(comic.id || ""),
          title: comic.title || "",
          subTitle: comic.author || "",
          cover: comic.pic || "",
          tags: String(comic.tags || "").split(",").filter(Boolean),
          description: comic.intro || "",
          status: comic.status == 0 ? "连载中" : "已完结",
        });
      }
      return {
        comics: data.map(parseComic),
        maxPage,
      };
    },
    // provide options for category comic loading
    optionList: [
      {
        options: ["2-全部", "0-连载中", "1-已完结"],
      },
      {
        options: [
          "0-全部",
          "1-周一",
          "2-周二",
          "3-周三",
          "4-周四",
          "5-周五",
          "6-周六",
          "7-周日",
        ],
      },
      {
        options: ["0-更新", "1-新作", "2-畅销", "3-热门", "4-收藏"],
      },
    ],
  };

  /// search related
  search = {
    /**
     * load search result
     * @param keyword {string}
     * @param options {string[]} - options from optionList
     * @param page {number}
     * @returns {Promise<{comics: Comic[], maxPage: number}>}
     */
    load: async (keyword, options, page) => {
      return this.searchComics(keyword, page);
    },
  };

  /// single comic related
  comic = {
    /**
     * load comic info
     * @param id {string}
     * @returns {Promise<ComicDetails>}
     */
    loadInfo: async (id) => {
      let url = `${this.api}/comic/${id}`;
      let data = await this.fetchJson(url, {
        payload: undefined,
        validator: (json) => json && json.data && (json.data.id != null || json.data.title),
      }).then((res) => res.data);

      let chapterId = data.id;
      let chapterApi = `${this.api}/comic/chapter`;
      let firstRes = await this.fetchJson(chapterApi, {
        params: {
          comicId: chapterId,
          page: 1,
          pageSize: 1,
        },
      });
      let total = Number(firstRes && firstRes.pagination && firstRes.pagination.total) || 0;
      let chapters = new Map();
      const addChapters = (list) => {
        (list || []).forEach((item) => {
          if (item && item.id != null) {
            chapters.set(item.id.toString(), String(item.title || ""));
          }
        });
      };

      if (total > 0) {
        let chapterRes = await this.fetchJson(chapterApi, {
          params: {
            comicId: chapterId,
            page: 1,
            pageSize: total,
          },
        });
        let firstList = (chapterRes && chapterRes.data) || [];
        addChapters(firstList);

        // 若服务端限制单页条数导致未一次返回全部章节，自动翻页补全。
        if (firstList.length > 0 && chapters.size < total) {
          const perPage = firstList.length;
          const totalPages = Math.ceil(total / perPage);
          for (let p = 2; p <= totalPages; p++) {
            const pageRes = await this.fetchJson(chapterApi, {
              params: {
                comicId: chapterId,
                page: p,
                pageSize: perPage,
              },
            });
            const pageList = (pageRes && pageRes.data) || [];
            if (!pageList.length) break;
            addChapters(pageList);
          }
        }
      }

      let updateTime;
      if (data.editTime) {
        const d = new Date(Number(data.editTime) * 1000);
        if (!Number.isNaN(d.getTime())) {
          const pad = (n) => String(n).padStart(2, "0");
          updateTime = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
        }
      }

      return new ComicDetails({
        title: String(data.title || ""),
        subTitle: String(data.author || ""),
        cover: data.cover || "",
        tags: {
          类型: String(data.tags || "").split(",").filter(Boolean),
          状态: data.status == 0 ? ["连载中"] : ["已完结"],
        },
        chapters,
        description: data.intro || "",
        updateTime,
      });
    },
    /**
     * load images of a chapter
     * @param comicId {string}
     * @param epId {string?}
     * @returns {Promise<{images: string[]}>}
     */
    loadEp: async (comicId, epId) => {
      if (epId === undefined || epId === null || epId === "" || epId === "null" || epId === "undefined") {
        throw "章节 id 无效（当前漫画没有可用章节）";
      }
      let imgApi = `${this.api}/comic/image/${epId}`;
      let baseParams = {
        page: 1,
        page_size: 1,
        image_source: this.imageBase,
      };
      let firstRes = await this.fetchJson(imgApi, {
        params: baseParams,
        validator: (json) => json && json.data && json.data.pagination,
      });
      let pageNum = Number(firstRes.data.pagination.total) || 0;
      if (pageNum <= 0) {
        throw "章节图片为空，请稍后重试或切换线路";
      }
      let imageRes = await this.fetchJson(imgApi, {
        params: {
          ...baseParams,
          page_size: pageNum,
          pageSize: pageNum,
        },
        validator: (json) => json && json.data && Array.isArray(json.data.images) && json.data.images.length > 0,
      }).then((res) => res.data.images);
      let images = (imageRes || []).map((item) => item.url).filter(Boolean);
      // 若服务端限制单页返回条数，自动翻页补全剩余图片。
      if (images.length > 0 && images.length < pageNum) {
        const perPage = images.length;
        const totalPages = Math.ceil(pageNum / perPage);
        for (let p = 2; p <= totalPages; p++) {
          const pageRes = await this.fetchJson(imgApi, {
            params: {
              ...baseParams,
              page: p,
              page_size: perPage,
              pageSize: perPage,
            },
            validator: (json) => json && json.data && Array.isArray(json.data.images),
          }).then((res) => res.data.images);
          const pageUrls = (pageRes || []).map((item) => item.url).filter(Boolean);
          if (!pageUrls.length) break;
          for (const u of pageUrls) {
            if (!images.includes(u)) images.push(u);
          }
        }
      }
      if (images.length === 0) {
        throw "章节图片为空，请稍后重试或切换线路";
      }
      return {
        images,
      };
    },
    onImageLoad: (url, comicId, epId) => this.imageLoadingConfig(url, 0, null, true),
    onThumbnailLoad: (url) => this.imageLoadingConfig(url, 0, null, false),
  };
}
