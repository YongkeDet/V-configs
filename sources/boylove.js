/**
 * 香香腐宅 / BoyLove
 * 接口与图片拼接协议参考 Keiyoushi 和 Aidoku 的公开适配。
 * https://github.com/keiyoushi/extensions-source/tree/main/src/zh/boylove
 * https://github.com/Aidoku-Community/sources/tree/main/sources/zh.boylove
 * 已用公开页面样本验证；未完成手机端在线实测。
 */
class BoyLove extends ComicSource {
  name = "香香腐宅";
  key = "boylove";
  version = "1.0.0";
  minAppVersion = "1.4.0";
  url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/boylove.js";

  settings = {
    base_url: {
      title: "站点地址",
      type: "input",
      validator: "^https://(?:[a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}/?$",
      default: "https://boylove.cc",
    },
    image_url: {
      title: "相对图片地址使用的域名",
      type: "input",
      validator: "^https://(?:[a-zA-Z0-9-]+\\.)+[a-zA-Z]{2,}/?$",
      default: "https://blcnimghost2.cc",
    },
  };

  setting(key) {
    try { return this.loadSetting(key) || this.settings[key].default; }
    catch (_) { return this.settings[key].default; }
  }

  origin(key) {
    const value = String(this.setting(key)).trim().replace(/\/+$/, "");
    if (!/^https:\/\/(?:[a-z0-9-]+\.)+[a-z]{2,}$/i.test(value)) {
      throw new Error("香香腐宅：请在源设置中填写完整的 HTTPS 域名。");
    }
    return value;
  }

  get baseUrl() { return this.origin("base_url"); }

  headers(referer) {
    return {
      "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
      Referer: referer || this.baseUrl + "/",
    };
  }

  absolute(value, origin) {
    const text = String(value || "").trim().replace(/&amp;/g, "&");
    if (!text) return "";
    if (/^https?:\/\//i.test(text)) return text;
    if (text.startsWith("//")) return "https:" + text;
    if (/^[a-z][a-z0-9+.-]*:/i.test(text)) return "";
    return (origin || this.baseUrl) + "/" + text.replace(/^\/+/, "");
  }

  imageUrl(value) { return this.absolute(value, this.origin("image_url")); }

  numericId(value) {
    const text = String(value == null ? "" : value).trim();
    if (/^[1-9]\d*$/.test(text)) return text;
    const match = text.match(/\/id\/([1-9]\d*)(?:[/.?#]|$)/);
    if (match) return match[1];
    throw new Error("香香腐宅：漫画或章节编号无效。");
  }

  async request(path, json = false) {
    // 跟随公开适配的每秒最多两次请求，避免搜索和章节并发触发限流。
    const task = (this._requestQueue || Promise.resolve()).then(async () => {
      const delay = 500 - (Date.now() - (this._lastRequest || 0));
      if (delay > 0) await new Promise((resolve) => setTimeout(resolve, delay));
      this._lastRequest = Date.now();
      const response = await Network.get(this.baseUrl + path, this.headers());
      if (response.status !== 200) {
        const hint = response.status === 401 || response.status === 403
          ? "，请确认网络可访问站点；如需登录，请使用源设置中的网页登录。" : "，请稍后重试。";
        throw new Error("香香腐宅：HTTP " + response.status + hint);
      }
      const body = String(response.body || "").replace(/^\ufeff/, "");
      if (/Site Unavailable|Unable to access this site|Just a moment|cf-chl-|正在验证浏览器/i.test(body)) {
        throw new Error("香香腐宅：站点未返回正常内容，请检查网络或在源设置中使用可访问的官方域名。");
      }
      if (!json) return body;
      try { return JSON.parse(body); }
      catch (_) { throw new Error("香香腐宅：接口返回了网页或异常数据，可能需要登录或完成站点验证。"); }
    });
    this._requestQueue = task.then(() => undefined, () => undefined);
    return task;
  }

  listData(json) {
    const data = json && (json.result != null ? json.result : json.data);
    if (Array.isArray(data)) return { list: data };
    if (data && Array.isArray(data.list)) return data;
    throw new Error("香香腐宅：" + String(json && (json.msg || json.info) || "漫画列表格式已变化，请更新漫画源。"));
  }

  parseComic(item) {
    const id = this.numericId(item.id);
    const title = String(item.title || item.name || "").trim();
    if (!title) throw new Error("香香腐宅：漫画名称缺失。");
    const tags = Array.isArray(item.keyword) ? item.keyword : String(item.keyword || "").split(/[,，]/);
    if (!this._comicCache) this._comicCache = new Map();
    this._comicCache.set(id, item);
    while (this._comicCache.size > 80) this._comicCache.delete(this._comicCache.keys().next().value);
    return new Comic({
      id, title,
      cover: this.imageUrl(item.image || item.cover),
      subTitle: String(item.auther || item.author || ""),
      description: String(item.desc || item.description || ""),
      tags: tags.map((tag) => String(tag).trim()).filter(Boolean),
    });
  }

  pageResult(json, page, expectedSize) {
    const data = this.listData(json);
    const totalPage = Number(data.totalPage || data.pages);
    let maxPage = null;
    if (!data.list.length || data.lastPage === true || data.lastPage === 1 || data.lastPage === "true") maxPage = page;
    else if (Number.isInteger(totalPage) && totalPage > 0) maxPage = Math.max(page, totalPage);
    else if (data.lastPage == null && expectedSize && data.list.length < expectedSize) maxPage = page;
    return { comics: data.list.map((item) => this.parseComic(item)), maxPage };
  }

  get account() {
    const source = this;
    return {
      loginWithWebview: {
        url: source.baseUrl + "/home/user/index",
        checkStatus: (url, title) => String(url).startsWith(source.baseUrl + "/home/user/") && !/登录|登入|login|auth/i.test(String(title)),
      },
      logout: () => Network.deleteCookies(source.baseUrl),
    };
  }

  explore = [
    {
      title: "香香腐宅·热门",
      type: "multiPageComicList",
      load: async (page) => this.pageResult(await this.request(
        "/home/api/getpage/tp/1-topestmh-" + (Math.max(1, page) - 1), true
      ), page),
    },
    {
      title: "香香腐宅·更新",
      type: "multiPageComicList",
      load: async (page) => this.pageResult(await this.request(
        "/home/Api/getDailyUpdate.html?widx=11&page=" + (Math.max(1, page) - 1) + "&limit=18&lastpage=0", true
      ), page, 18),
    },
  ];

  search = {
    load: async (keyword, options, page) => {
      keyword = String(keyword || "").replace(/[\u200b-\u200d\ufeff]/g, "").trim();
      if (!keyword) return { comics: [], maxPage: 1 };
      return this.pageResult(await this.request(
        "/home/api/searchk?keyword=" + encodeURIComponent(keyword) + "&type=1&pageNo=" + Math.max(1, page), true
      ), page);
    },
  };

  category = {
    title: "香香腐宅",
    parts: [{
      name: "地区与题材",
      type: "fixed",
      categories: ["全部", "日漫", "韩漫", "国漫", "台漫", "恋爱", "甜文", "校园", "奇幻", "古风", "都市", "日常"],
      categoryParams: ["0", "日漫", "韩漫", "国漫", "台漫", "恋爱", "甜文", "校园", "奇幻", "古风", "都市", "日常"],
      itemType: "category",
    }],
    enableRankingPage: false,
  };

  categoryComics = {
    load: async (category, param, options, page) => {
      options = options || [];
      const status = ["2", "0", "1"].includes(String(options[0])) ? String(options[0]) : "2";
      const sort = ["1", "0"].includes(String(options[1])) ? String(options[1]) : "1";
      const permission = ["2", "0", "1"].includes(String(options[2])) ? String(options[2]) : "2";
      const tag = encodeURIComponent(param || "0");
      const path = "/home/api/cate/tp/1-" + tag + "-" + status + "-" + sort + "-" + Math.max(1, page) + "-0-1-" + permission;
      return this.pageResult(await this.request(path, true), page);
    },
    optionList: [
      { options: ["2-全部状态", "0-连载中", "1-已完结"] },
      { options: ["1-最新更新", "0-热门"] },
      { options: ["2-全部权限", "0-公开漫画", "1-VIP漫画"] },
    ],
  };

  async chapters(id) {
    const items = [];
    const seen = new Set();
    let expectedTotal = null;
    for (let page = 1; page <= 20; page++) {
      let data;
      try {
        data = this.listData(await this.request("/home/api/getChapterListInChapter/tp/" + id + "-0-" + page + "-1000", true));
      } catch (error) {
        if (page !== 1 || !/HTTP 404|列表格式已变化/.test(String(error))) throw error;
        data = this.listData(await this.request("/home/api/chapter_list/tp/" + id, true));
      }
      if (data.totalRow != null && Number.isInteger(Number(data.totalRow)) && Number(data.totalRow) >= 0) {
        const total = Number(data.totalRow);
        if (expectedTotal != null && expectedTotal !== total) throw new Error("香香腐宅：章节目录在读取时发生变化，请重试。");
        expectedTotal = total;
      }
      let added = 0;
      for (const item of data.list) {
        const key = this.numericId(item.id);
        if (!seen.has(key)) { seen.add(key); items.push(item); added++; }
      }
      const totalPage = Number(data.totalPage || data.pages);
      const isLast = data.lastPage === true || data.lastPage === 1 || data.lastPage === "true";
      if (!data.list.length || isLast || (totalPage > 0 && page >= totalPage) || (data.lastPage == null && !totalPage && data.list.length < 1000)) break;
      if (!added) throw new Error("香香腐宅：站点返回重复章节，无法确认目录完整性。");
      if (page === 20) throw new Error("香香腐宅：章节目录过大，读取未完成，请更新漫画源。");
    }
    if (expectedTotal != null && expectedTotal !== items.length) throw new Error("香香腐宅：章节目录未完整返回，请重试。");
    // 接口默认从最新章节返回，按上传时间恢复顺序；缺少时间时沿用倒序结果。
    const time = (item) => {
      const raw = item.create_time;
      if (raw == null || raw === "") return NaN;
      return /^\d+$/.test(String(raw)) ? Number(raw) * 1000 : Date.parse(String(raw).replace(" ", "T"));
    };
    if (items.length > 1 && items.every((item) => Number.isFinite(time(item)))) items.sort((a, b) => time(a) - time(b));
    else items.reverse();
    const result = new Map();
    for (const item of items) result.set(this.numericId(item.id), (Number(item.isvip) === 1 ? "[VIP] " : "") + String(item.title || "未命名章节").trim());
    return result;
  }

  parseDetails(html, id) {
    const document = new HtmlDocument(html);
    const cached = this._comicCache && this._comicCache.get(id) || {};
    const title = document.querySelector("div.title > h1") || document.querySelector(".stui-content__detail h1");
    const cover = document.querySelector("a.play");
    const description = document.querySelector("span.detail-text");
    const authorNames = [], tags = [];
    for (const item of document.querySelectorAll("p.data")) {
      const text = item.text || "";
      if (/作者|著者/.test(text)) authorNames.push(...item.querySelectorAll("a").map((a) => a.text.trim()).filter(Boolean));
      if (/标签|標籤|题材|題材/.test(text)) tags.push(...item.querySelectorAll("a").map((a) => a.text.trim()).filter(Boolean));
    }
    const name = title && title.text.trim() || cached.title;
    if (!name) throw new Error("香香腐宅：漫画详情页面格式已变化，请更新漫画源。");
    return {
      title: name,
      cover: this.imageUrl(cover && (cover.attributes["data-original"] || cover.attributes["data-src"]) || cached.image),
      subTitle: authorNames.join(", ") || cached.auther || cached.author || "",
      description: description && description.text.trim() || cached.desc || "",
      tags: {
        作者: authorNames.length ? [...new Set(authorNames)] : [cached.auther || cached.author || ""].filter(Boolean),
        标签: tags.length ? [...new Set(tags)] : String(cached.keyword || "").split(/[,，]/).filter(Boolean),
      },
      url: this.baseUrl + "/home/book/index/id/" + id,
    };
  }

  parseImages(html) {
    const document = new HtmlDocument(html);
    let nodes = document.querySelectorAll("section .reader-cartoon-image img, section img.lazy");
    if (!nodes.length) nodes = document.querySelectorAll("section img");
    let parts = 0;
    for (const script of document.querySelectorAll("script")) {
      const code = script.text || "";
      if (!code.includes("firstMergeImg") || !code.includes("imageData")) continue;
      const prefix = code.split("var scrollTop")[0];
      const matches = [...prefix.matchAll(/\bvar\s+randomClass\s*=\s*(\d+)\s*;/g)];
      if (!matches.length) throw new Error("香香腐宅：图片拼接参数无法识别，请更新漫画源。");
      parts = Number(matches[matches.length - 1][1]);
      if (!Number.isInteger(parts) || parts < 1 || parts > 1000) throw new Error("香香腐宅：图片拼接参数异常。");
    }
    const images = [];
    for (const node of nodes) {
      const raw = String(node.attributes["data-original"] || node.attributes["data-src"] || node.attributes.src || "").trim();
      if (!raw || /(?:\/static\/|\/load\.(?:png|gif)|^data:|^javascript:)/i.test(raw)) continue;
      const url = this.imageUrl(raw);
      if (url) images.push(url.split("#")[0] + (parts > 1 ? "#venera_boylove_parts=" + parts : ""));
    }
    if (!images.length) throw new Error("香香腐宅：本章没有可读取的图片，可能需要在源设置中登录或取得站点阅读权限。");
    return images;
  }

  restoreImageScript(parts) {
    return `function modifyImage(image) {
      const count = ${parts};
      const width = image.width, height = image.height;
      if (count <= 1 || height >= 4000 || width < count) return image;
      const result = Image.empty(width, height);
      const stripWidth = Math.floor(width / count);
      for (let i = 1; i < count; i++) {
        const strip = image.copyRange(width - stripWidth * i, 0, stripWidth, height);
        if (strip == null) throw new Error("香香腐宅图片分块失败。");
        result.fillImageAt(stripWidth * (i - 1), 0, strip);
      }
      const tailWidth = width - stripWidth * (count - 1);
      const tail = image.copyRange(0, 0, tailWidth, height);
      if (tail == null) throw new Error("香香腐宅图片分块失败。");
      result.fillImageAt(stripWidth * (count - 1), 0, tail);
      return result;
    }`;
  }

  imageConfig(url, epId) {
    const match = String(url).match(/#venera_boylove_parts=(\d+)$/);
    const parts = match ? Number(match[1]) : 0;
    const result = {
      url: this.imageUrl(String(url).split("#")[0]),
      headers: this.headers(epId ? this.baseUrl + "/home/book/capter/id/" + this.numericId(epId) : undefined),
    };
    if (parts > 1 && parts <= 1000) result.modifyImage = this.restoreImageScript(parts);
    return result;
  }

  comic = {
    loadInfo: async (id) => {
      id = this.numericId(id);
      const html = await this.request("/home/book/index/id/" + id);
      const details = this.parseDetails(html, id);
      const chapters = await this.chapters(id);
      return new ComicDetails({ ...details, chapters });
    },
    loadEp: async (comicId, epId) => {
      this.numericId(comicId);
      epId = this.numericId(epId);
      return { images: this.parseImages(await this.request("/home/book/capter/id/" + epId)) };
    },
    onImageLoad: (url, comicId, epId) => this.imageConfig(url, epId),
    onThumbnailLoad: (url) => this.imageConfig(url),
    onClickTag: (namespace, tag) => namespace === "作者"
      ? { action: "search", keyword: tag }
      : { action: "category", keyword: tag, param: tag },
  };
}
