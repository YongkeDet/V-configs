/** @type {import('./_venera_.js')} */
class MH18 extends ComicSource {
  // name of the source
  name = "18漫画"

  // unique id of the source
  key = "mh18"

  version = "1.1.0"

  minAppVersion = "1.4.6"

  // update url
  url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/mh18.js"

  settings = {
    domains: {
      title: "域名",
      type: "input",
      default: "18mh.org"
    }
  }

  get domain() {
    let raw = this.loadSetting("domains");
    if (typeof raw !== "string" || !raw.trim()) {
      return "18mh.org";
    }
    return raw.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
  }

  get baseUrl() {
    return `https://${this.domain}`;
  }

  // 注意：不硬编码 User-Agent，保持与 Venera 内置 WebView 相同 UA，
  // 以便通过「登录」完成 Cloudflare 验证后自动复用 cf_clearance Cookie。
  get headers() {
    return {
      "Referer": `${this.baseUrl}/`
    };
  }

  isCloudflareChallenge(status, body) {
    const text = String(body || "");
    if (status === 403 || status === 503) {
      if (
        /Just a moment|cf-browser-verification|challenge-platform|__cf_chl_|challenges\.cloudflare/i.test(text)
      ) {
        return true;
      }
      return true;
    }
    return /challenge-platform|cf-browser-verification|__cf_chl_/i.test(text);
  }

  async fetchPage(url, extraHeaders = {}) {
    const res = await Network.get(url, {
      ...this.headers,
      ...extraHeaders
    });
    if (this.isCloudflareChallenge(res.status, res.body)) {
      throw "触发 Cloudflare 人机验证（403）：请在漫画源设置中点击「登录」，通过内置浏览器完成一次验证后返回刷新即可使用。";
    }
    if (res.status !== 200) {
      throw `Invalid status code: ${res.status}`;
    }
    return res;
  }

  account = {
    loginWithWebview: {
      url: "https://18mh.org/",
      checkStatus: (url, title) => {
        if (!url || !title) return false;
        const cleanTitle = String(title).trim();
        if (!cleanTitle || cleanTitle === this.domain || cleanTitle === "18mh.org") {
          return false;
        }
        if (/moment|Cloudflare|challenge|Attention Required|请稍[候后]|正在验证|安全检查|Access denied/i.test(cleanTitle)) {
          return false;
        }
        return url.includes(this.domain) || url.includes("18mh.org");
      },
      onLoginSuccess: () => {
        const cookies = Network.getCookies(this.baseUrl);
        console.log("[MH18] Cloudflare verification completed. Cookies:", cookies ? cookies.length : 0);
      }
    },
    loginWithCookies: {
      fields: ["cf_clearance"],
      validate: async (values) => {
        if (!values || !values[0]) return false;
        Network.setCookies(this.baseUrl, [
          new Cookie({
            name: "cf_clearance",
            value: String(values[0]).trim(),
            domain: `.${this.domain}`,
          })
        ]);
        try {
          const resp = await Network.get(`${this.baseUrl}/`, this.headers);
          return resp.status === 200 && !this.isCloudflareChallenge(resp.status, resp.body);
        } catch (_) {
          return false;
        }
      }
    },
    logout: () => {
      Network.deleteCookies(this.baseUrl);
    },
    registerWebsite: null
  }

  toAbsUrl(url) {
    if (!url) return "";
    const trimmed = String(url).trim();
    if (trimmed.startsWith("//")) return `https:${trimmed}`;
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `${this.baseUrl}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
  }

  parseComics(doc) {
    const result = [];
    if (!doc) return result;
    for (let item of doc.querySelectorAll(".pb-2")) {
      const a = item.querySelector("a");
      const h3 = item.querySelector("h3");
      const img = item.querySelector("img");
      if (!a || !h3) continue;
      const cover = img ? (img.attributes["data-src"] || img.attributes["src"] || "") : "";
      result.push(new Comic({
        id: a.attributes["href"],
        title: h3.text.trim(),
        cover: this.toAbsUrl(cover)
      }));
    }
    return result;
  }

  // explore page list
  explore = [
    {
      title: this.name,
      type: "multiPartPage",
      load: async () => {
        const res = await this.fetchPage(`${this.baseUrl}/`);
        const document = new HtmlDocument(res.body);
        try {
          const result = [];
          const recentContainer = document.querySelector(".pb-unit-md");
          if (recentContainer) {
            const recentComics = [];
            for (let item of recentContainer.querySelectorAll(".slicarda")) {
              const h3 = item.querySelector("h3");
              const img = item.querySelector("img");
              if (!item.attributes["href"] || !h3) continue;
              const cover = img ? (img.attributes["data-src"] || img.attributes["src"] || "") : "";
              recentComics.push(new Comic({
                id: item.attributes["href"],
                title: h3.text.trim(),
                cover: this.toAbsUrl(cover)
              }));
            }
            if (recentComics.length > 0) {
              result.push({ title: "近期更新", comics: recentComics, viewMore: null });
            }
          }

          const cardlists = document.querySelectorAll(".cardlist");
          const hometitles = document.querySelectorAll(".hometitle");
          const count = Math.min(hometitles.length, cardlists.length);
          for (let i = 0; i < count; i++) {
            const titleText = (hometitles[i].querySelector("h2")?.text || hometitles[i].text || "").trim();
            const comics = this.parseComics(cardlists[i]);
            if (comics.length === 0) continue;
            const href = hometitles[i].attributes["href"];
            result.push({
              title: titleText || `分区 ${i + 1}`,
              comics: comics,
              viewMore: href ? {
                page: "category",
                attributes: {
                  category: titleText,
                  param: href
                }
              } : null
            });
          }

          if (result.length === 0) {
            throw "未解析到首页漫画内容，请检查站点域名或先在源设置中点击「登录」通过 Cloudflare 验证。";
          }
          return result;
        } finally {
          document.dispose();
        }
      }
    }
  ]

  // categories
  category = {
    title: this.name,
    parts: [
      {
        name: "类型",
        type: "fixed",
        categories: [
          "全部",
          "韓漫",
          "真人寫真",
          "日漫",
          "AI寫真",
          "熱門漫畫"
        ],
        itemType: "category",
        categoryParams: [
          "/manga",
          "/manga-genre/hanman",
          "/manga-genre/zhenrenxiezhen",
          "/manga-genre/riman",
          "/manga-genre/aixiezhen",
          "/manga-genre/hots"
        ],
      },
      {
        name: "标签",
        type: "fixed",
        categories: [
          "多人",
          "慾望",
          "正妹",
          "同居",
          "女學生",
          "劇情",
          "偷情",
          "校园",
          "逆襲",
          "办公室",
          "誘惑",
          "反转",
          "熟女",
          "人妻",
          "初戀",
          "少妇",
          "刺激",
          "女大学生",
          "治疗",
          "超能力",
          "浪漫校园",
          "戏剧",
          "学姐",
          "大学生",
          "泳衣",
          "暧昧",
          "写真",
          "女神",
          "大尺度",
          "纯情警察"
        ],
        itemType: "category",
        categoryParams: [
          "/manga-tag/duoren",
          "/manga-tag/yuwang",
          "/manga-tag/zhengmei",
          "/manga-tag/tongju",
          "/manga-tag/nxuesheng",
          "/manga-tag/juqing",
          "/manga-tag/touqing",
          "/manga-tag/xiaoyuan",
          "/manga-tag/nixi",
          "/manga-tag/bangongshi",
          "/manga-tag/youhuo",
          "/manga-tag/fanzhuan",
          "/manga-tag/shun",
          "/manga-tag/renqi",
          "/manga-tag/chulian",
          "/manga-tag/shaofu",
          "/manga-tag/ciji",
          "/manga-tag/ndaxuesheng",
          "/manga-tag/zhiliao",
          "/manga-tag/chaonengli",
          "/manga-tag/langmanxiaoyuan",
          "/manga-tag/xiju",
          "/manga-tag/xuejie",
          "/manga-tag/daxuesheng",
          "/manga-tag/yongyi",
          "/manga-tag/aimei",
          "/manga-tag/xiezhen",
          "/manga-tag/nshen",
          "/manga-tag/dachidu",
          "/manga-tag/chunqingjingcha"
        ],
      }
    ],
    enableRankingPage: false,
  }

  /// category comic loading related
  categoryComics = {
    load: async (category, params, options, page) => {
      const res = await this.fetchPage(`${this.baseUrl}${params}/page/${page}`);
      const document = new HtmlDocument(res.body);
      try {
        let maxPage = 1;
        try {
          const btns = document.querySelectorAll("button.text-small");
          if (btns.length > 0) {
            const parsed = parseInt(btns.pop().text.replace(/\s+/g, ""), 10);
            if (!isNaN(parsed) && parsed > 0) maxPage = parsed;
          }
        } catch (_) {
          maxPage = 1;
        }
        return {
          comics: this.parseComics(document),
          maxPage: maxPage
        };
      } finally {
        document.dispose();
      }
    }
  }

  /// search related
  search = {
    load: async (keyword, options, page) => {
      const res = await this.fetchPage(`${this.baseUrl}/s/${encodeURIComponent(keyword)}?page=${page}`);
      const document = new HtmlDocument(res.body);
      try {
        let maxPage = 1;
        try {
          const btns = document.querySelectorAll("button.text-small");
          if (btns.length > 0) {
            const parsed = parseInt(btns.pop().text.replace(/\s+/g, ""), 10);
            if (!isNaN(parsed) && parsed > 0) maxPage = parsed;
          }
        } catch (_) {
          maxPage = 1;
        }
        return {
          comics: this.parseComics(document),
          maxPage: maxPage
        };
      } finally {
        document.dispose();
      }
    },
    enableTagsSuggestions: false,
  }

  /// single comic related
  comic = {
    onThumbnailLoad: (url) => {
      return {
        headers: this.headers
      };
    },
    onImageLoad: (url, comicId, epId) => {
      return {
        headers: this.headers
      };
    },
    loadInfo: async (id) => {
      const targetUrl = /^https?:\/\//i.test(id)
        ? id
        : `${this.baseUrl}${String(id).startsWith("/") ? "" : "/"}${id}`;
      const res = await this.fetchPage(targetUrl);
      const document = new HtmlDocument(res.body);
      try {
        const title = (document.querySelector(".text-xl")?.text || "").trim().split("   ")[0] || "未知标题";
        const coverEl = document.querySelector(".object-cover");
        const cover = this.toAbsUrl(coverEl?.attributes["data-src"] || coverEl?.attributes["src"] || "");
        const description = (document.querySelector("p.text-medium")?.text || "").trim();
        const infos = document.querySelectorAll("div.py-1");
        const tags = { "作者": [], "类型": [], "标签": [] };
        if (infos[0]) {
          for (let author of infos[0].querySelectorAll("a > span")) {
            let author_name = author.text.trim();
            if (author_name.endsWith(",")) {
              author_name = author_name.slice(0, -1).trim();
            }
            if (author_name) tags["作者"].push(author_name);
          }
        }
        if (infos[1]) {
          for (let category of infos[1].querySelectorAll("a > span")) {
            let category_name = category.text.trim();
            if (category_name.endsWith(",")) {
              category_name = category_name.slice(0, -1).trim();
            }
            if (category_name) tags["类型"].push(category_name);
          }
        }
        if (infos[2]) {
          for (let tag of infos[2].querySelectorAll("a")) {
            const t = tag.text.replace(/\s+/g, "").replace("#", "");
            if (t) tags["标签"].push(t);
          }
        }
        const mangaId = document.querySelector("#mangachapters")?.attributes["data-mid"];
        const chapters = {};
        if (mangaId) {
          const chapterRes = await this.fetchPage(
            `${this.baseUrl}/manga/get?mid=${encodeURIComponent(mangaId)}&mode=all&t=${Date.now()}`,
            { "X-Requested-With": "XMLHttpRequest", "Referer": targetUrl }
          );
          const chapterDoc = new HtmlDocument(chapterRes.body);
          try {
            for (let ch of chapterDoc.querySelectorAll(".chapteritem")) {
              const info = ch.querySelector("a");
              const titleNode = ch.querySelector(".chaptertitle");
              if (!info || !titleNode) continue;
              chapters[`${info.attributes["data-ms"]}@${info.attributes["data-cs"]}`] = titleNode.text.trim();
            }
          } finally {
            chapterDoc.dispose();
          }
        }
        const recommend = [];
        for (let item of document.querySelectorAll("div.cardlist > div.pb-2")) {
          const a = item.querySelector("a");
          const h3 = item.querySelector("h3");
          const img = item.querySelector("img");
          if (!a || !h3) continue;
          const recCover = img ? (img.attributes["data-src"] || img.attributes["src"] || "") : "";
          recommend.push(new Comic({
            id: a.attributes["href"],
            title: h3.text.trim(),
            cover: this.toAbsUrl(recCover)
          }));
        }
        return new ComicDetails({
          title: title,
          cover: cover,
          description: description,
          tags: tags,
          chapters: chapters,
          recommend: recommend,
        });
      } finally {
        document.dispose();
      }
    },

    loadEp: async (comicId, epId) => {
      const ids = String(epId || "").split("@");
      if (ids.length < 2) {
        throw "无效的章节ID";
      }
      const res = await this.fetchPage(
        `${this.baseUrl}/chapter/getcontent?m=${encodeURIComponent(ids[0])}&c=${encodeURIComponent(ids[1])}`,
        { "X-Requested-With": "XMLHttpRequest" }
      );
      const document = new HtmlDocument(res.body);
      try {
        const container = document.querySelector("#chapcontent");
        if (!container) {
          throw "未找到章节图片容器，可能需先在源设置中通过 Cloudflare 验证。";
        }
        const images = [];
        for (let i of container.querySelectorAll("img")) {
          const raw = i.attributes["data-src"] || i.attributes["src"] || "";
          const abs = this.toAbsUrl(raw);
          if (abs) images.push(abs);
        }
        if (images.length === 0) {
          throw "本章未解析到有效图片";
        }
        return { images };
      } finally {
        document.dispose();
      }
    },

    enableTagsTranslate: false,
  }
}
