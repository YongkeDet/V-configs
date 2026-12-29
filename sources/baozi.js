class Baozi extends ComicSource {
  // 此漫画源的名称
  name = "包子漫画";

  // 唯一标识符
  key = "baozi";

  version = "1.2.1";

  minAppVersion = "1.4.0";

  // 更新链接
  url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/baozi.js";

  static BROWSER_UA =
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

  // 2026-12-29 实测直连返回 200 的 www 镜像优先排序（旧 cn.*/tw.* 子域已普遍超时或 302 至 403）
  static WWW_MIRROR_DOMAINS = [
    "baozimhcn.com",
    "twmanga.com",
    "czmanga.com",
  ];

  // 完整镜像域名列表（供设置项与容灾兜底使用）
  static MIRROR_DOMAINS = [
    "baozimhcn.com",
    "twmanga.com",
    "czmanga.com",
    "webmota.com",
    "kukuc.co",
    "dinnerku.com",
    "bzmgcn.com",
  ];

  // 已知当前长期超时失效的旧默认域名，自动迁移到最新可用镜像
  static STALE_DEFAULT_DOMAINS = [
    "webmota.com",
    "kukuc.co",
    "dinnerku.com",
  ];

  // 已知失效或证书异常的旧图片 CDN，自动忽略回退默认
  static DEAD_CDN_DOMAINS = [
    "ascn-a3.bzcdn.net",
    "asgb-a3.bzcdn.net",
  ];

  static activeOrigin = null;
  static lastLangDomain = null;
  static originFailScores = {};

  settings = {
    language: {
      title: "简繁切换",
      type: "select",
      options: [
        { value: "cn", text: "简体" },
        { value: "tw", text: "繁體" },
      ],
      default: "cn",
    },
    domains: {
      title: "主域名",
      type: "select",
      options: [
        { value: "baozimhcn.com", text: "baozimhcn.com (推荐简体)" },
        { value: "twmanga.com", text: "twmanga.com (推荐繁体)" },
        { value: "czmanga.com", text: "czmanga.com" },
        { value: "webmota.com", text: "webmota.com" },
        { value: "kukuc.co", text: "kukuc.co" },
        { value: "dinnerku.com", text: "dinnerku.com" },
        { value: "bzmgcn.com", text: "bzmgcn.com" },
      ],
      default: "baozimhcn.com",
    },
    cdn_domains: {
      title: "图片资源站域名",
      type: "select",
      options: [
        { value: "", text: "默认" },
        { value: "s1.baozicdn.com" },
        { value: "s1.bzcdn.net" },
        { value: "as-rsa1-usla.baozicdn.com" },
        { value: "as.baozimh.com" },
      ],
      default: "",
    },
    image_quality: {
      title: "图片质量",
      type: "select",
      options: [
        {
          value: "/w640",
          text: "640p",
        },
        {
          value: "",
          text: "原图",
        },
      ],
      default: "/w640",
    },
  };

  // 动态生成语言与域名
  get lang() {
    let val = "";
    try {
      val = String(this.loadSetting("language") || "").trim();
    } catch (_) {}
    return val === "tw" ? "tw" : "cn";
  }

  get selectedDomain() {
    let domain = "";
    try {
      domain = String(this.loadSetting("domains") || "").trim();
    } catch (_) {}
    domain = domain.replace(/^https?:\/\//i, "").replace(/\/.*$/, "").toLowerCase();
    domain = domain.replace(/^(?:www|cn|tw)\./i, "");
    if (!domain || Baozi.STALE_DEFAULT_DOMAINS.includes(domain)) {
      return this.lang === "tw" ? "twmanga.com" : "baozimhcn.com";
    }
    return domain;
  }

  preferredOriginFor(domain, lang) {
    if (Baozi.WWW_MIRROR_DOMAINS.includes(domain)) {
      return `https://www.${domain}`;
    }
    return `https://${lang}.${domain}`;
  }

  get baseUrl() {
    const langDomain = `${this.lang}.${this.selectedDomain}`;
    if (Baozi.lastLangDomain !== null && Baozi.lastLangDomain !== langDomain) {
      Baozi.activeOrigin = null;
      Baozi.originFailScores[this.preferredOriginFor(this.selectedDomain, this.lang)] = 0;
    }
    Baozi.lastLangDomain = langDomain;
    return Baozi.activeOrigin || this.preferredOriginFor(this.selectedDomain, this.lang);
  }

  get activeCookieDomain() {
    const host = this.baseUrl.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
    const parts = host.split(".");
    return parts.length >= 2 ? parts.slice(-2).join(".") : host;
  }

  getCandidateOrigins() {
    const lang = this.lang;
    const otherLang = lang === "cn" ? "tw" : "cn";
    const selected = this.selectedDomain;
    const preferred = this.preferredOriginFor(selected, lang);

    // 检测用户是否手动切换了简繁或主域名
    const langDomain = `${lang}.${selected}`;
    if (Baozi.lastLangDomain !== null && Baozi.lastLangDomain !== langDomain) {
      Baozi.activeOrigin = null;
      Baozi.originFailScores[preferred] = 0;
    }
    Baozi.lastLangDomain = langDomain;

    const ordered = [];
    const add = (origin) => {
      if (origin && !ordered.includes(origin)) ordered.push(origin);
    };

    if (Baozi.activeOrigin) add(Baozi.activeOrigin);
    add(preferred);
    // 优先使用实测直连 200 的 www 镜像，按简繁语言排序
    const wwwMirrors = lang === "tw"
      ? ["twmanga.com", "baozimhcn.com", "czmanga.com"]
      : ["baozimhcn.com", "twmanga.com", "czmanga.com"];
    for (const d of wwwMirrors) add(`https://www.${d}`);
    for (const d of Baozi.MIRROR_DOMAINS) add(`https://${lang}.${d}`);
    for (const d of Baozi.MIRROR_DOMAINS) add(`https://${otherLang}.${d}`);

    return ordered
      .map((origin, idx) => ({
        origin,
        idx,
        score: Baozi.originFailScores[origin] ?? 0,
      }))
      .sort((a, b) => a.score - b.score || a.idx - b.idx)
      .map((item) => item.origin);
  }

  recordOriginFailure(origin, penalty = 3) {
    if (!origin) return;
    Baozi.originFailScores[origin] = (Baozi.originFailScores[origin] ?? 0) + penalty;
    if (Baozi.activeOrigin === origin) {
      Baozi.activeOrigin = null;
    }
  }

  recordOriginSuccess(origin) {
    if (!origin) return;
    Baozi.originFailScores[origin] = 0;
    Baozi.activeOrigin = origin;
  }

  buildHeaders(origin, extra = {}) {
    return {
      "User-Agent": Baozi.BROWSER_UA,
      Referer: `${origin}/`,
      ...extra,
    };
  }

  isSigninPage(body) {
    if (typeof body !== "string" || !body) return false;
    return (
      body.includes("登入賬號") ||
      body.includes("登录账号") ||
      body.includes("signin.min.js")
    );
  }

  isBlockedBody(body) {
    if (typeof body !== "string" || !body) return false;
    return (
      body.includes("gatekeeperChallenge") ||
      body.includes("challenge_required") ||
      body.includes("502 Bad Gateway")
    );
  }

  async requestWithFailover(pathOrBuilder, { method = "GET", headers = {}, body, expectJson = false, validator = null } = {}) {
    const candidates = this.getCandidateOrigins();
    let lastError = "包子漫画请求失败，请稍后重试或检查网络。";

    for (const origin of candidates) {
      const path = typeof pathOrBuilder === "function" ? pathOrBuilder(origin) : pathOrBuilder;
      const url = path.startsWith("http") ? path : `${origin}${path}`;
      const reqHeaders = this.buildHeaders(origin, {
        ...(expectJson ? { Accept: "application/json", Origin: origin } : {}),
        ...headers,
      });

      let res;
      try {
        res = method === "POST"
          ? await Network.post(url, reqHeaders, body)
          : await Network.get(url, reqHeaders);
      } catch (err) {
        this.recordOriginFailure(origin, 4);
        lastError = err;
        continue;
      }

      if (!res || res.status !== 200) {
        const status = res ? res.status : "unknown";
        this.recordOriginFailure(origin, status >= 500 || status === 403 ? 4 : 3);
        lastError = new Error(`包子漫画请求失败：HTTP ${status}，请稍后重试或切换主域名。`);
        continue;
      }

      if (this.isBlockedBody(res.body)) {
        this.recordOriginFailure(origin, 4);
        lastError = new Error("当前包子漫画线路暂不可用，请切换主域名或稍后重试。");
        continue;
      }

      if (expectJson) {
        let json;
        try {
          json = JSON.parse(res.body);
        } catch (_) {
          this.recordOriginFailure(origin, 4);
          lastError = new Error("包子漫画返回的数据格式异常。");
          continue;
        }
        if (validator && !validator(json)) {
          this.recordOriginFailure(origin, 3);
          lastError = new Error("包子漫画返回的数据内容异常。");
          continue;
        }
        this.recordOriginSuccess(origin);
        return { origin, res, json };
      }

      if (validator && !validator(res.body)) {
        this.recordOriginFailure(origin, 3);
        lastError = new Error("包子漫画页面内容异常。");
        continue;
      }

      this.recordOriginSuccess(origin);
      return { origin, res };
    }

    throw lastError;
  }

  /// 账号
  /// 设置为null禁用账号功能
  account = (() => {
    const self = this;
    return {
      /// 登录
      /// 返回任意值表示登录成功
      login: async (account, pwd) => {
        const payload =
          '------WebKitFormBoundaryFUNUxpOwyUaDop8s\r\nContent-Disposition: form-data; name="username"\r\n\r\n' +
          account +
          '\r\n------WebKitFormBoundaryFUNUxpOwyUaDop8s\r\nContent-Disposition: form-data; name="password"\r\n\r\n' +
          pwd +
          "\r\n------WebKitFormBoundaryFUNUxpOwyUaDop8s--\r\n";

        const { origin, json } = await self.requestWithFailover("/api/bui/signin", {
          method: "POST",
          headers: {
            "content-type":
              "multipart/form-data; boundary=----WebKitFormBoundaryFUNUxpOwyUaDop8s",
          },
          body: payload,
          expectJson: true,
          validator: (j) => j && j.data,
        });

        let token = json.data;
        const host = origin.replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
        const parts = host.split(".");
        const cookieDomain = parts.length >= 2 ? parts.slice(-2).join(".") : host;
        Network.setCookies(origin, [
          new Cookie({
            name: "TSID",
            value: token,
            domain: cookieDomain,
          }),
        ]);
        return "ok";
      },

      // 退出登录时将会调用此函数
      logout: () => {
        for (const d of Baozi.MIRROR_DOMAINS) {
          try {
            Network.deleteCookies(d);
          } catch (_) {}
        }
      },

      get registerWebsite() {
        return `${self.baseUrl}/user/signup`;
      },
    };
  })();

  /// 解析漫画列表
  parseComic(e) {
    const link = e.querySelector("a");
    const href = link && link.attributes ? link.attributes["href"] : "";
    if (!href) return null;
    const id = href.split("/").filter(Boolean).pop();
    if (!id) return null;
    const titleEl = e.querySelector("h3");
    const title = titleEl && titleEl.text ? titleEl.text.trim() : "";
    const imgEl = e.querySelector("a > amp-img") || e.querySelector("amp-img");
    const cover = imgEl && imgEl.attributes ? (imgEl.attributes["src"] || "") : "";
    const tags = (e.querySelectorAll("div.tabs > span") || [])
      .map((node) => (node && node.text ? node.text.trim() : ""))
      .filter(Boolean);
    const descEl = e.querySelector("small");
    const description = descEl && descEl.text ? descEl.text.trim() : "";
    return {
      id: id,
      title: title,
      cover: cover,
      tags: tags,
      description: description,
    };
  }

  parseJsonComic(e) {
    return {
      id: e.comic_id,
      title: e.name || "",
      subTitle: e.author || "",
      cover: e.topic_img
        ? `https://static-tw.baozimh.com/cover/${e.topic_img}?w=285&h=375&q=100`
        : "",
      tags: Array.isArray(e.type_names) ? e.type_names : [],
    };
  }

  /// 探索页面
  /// 一个漫画源可以有多个探索页面
  explore = [
    {
      /// 标题
      /// 标题同时用作标识符, 不能重复
      title: "包子漫画",

      /// singlePageWithMultiPart 或者 multiPageComicList
      type: "singlePageWithMultiPart",

      load: async () => {
        const { res } = await this.requestWithFailover("/", {
          validator: (body) => typeof body === "string" && body.includes("comics-card"),
        });
        let document = new HtmlDocument(res.body);
        let parts = document.querySelectorAll("div.index-recommend-items");
        let result = {};
        for (let part of parts) {
          let titleEl = part.querySelector(".catalog-title");
          let title = titleEl && titleEl.text ? titleEl.text.trim() : "";
          if (!title) continue;
          let comics = part
            .querySelectorAll("div.comics-card")
            .map((e) => this.parseComic(e))
            .filter(Boolean);
          if (comics.length > 0) {
            result[title] = comics;
          }
        }
        return result;
      },
    },
  ];

  /// 分类页面
  /// 一个漫画源只能有一个分类页面, 也可以没有, 设置为null禁用分类页面
  category = {
    /// 标题, 同时为标识符, 不能与其他漫画源的分类页面重复
    title: "包子漫画",
    parts: [
      {
        name: "类型",

        // fixed 或者 random
        // random用于分类数量相当多时, 随机显示其中一部分
        type: "fixed",

        // 如果类型为random, 需要提供此字段, 表示同时显示的数量
        // randomNumber: 5,

        categories: [
          "全部",
          "恋爱",
          "纯爱",
          "古风",
          "异能",
          "悬疑",
          "剧情",
          "科幻",
          "奇幻",
          "玄幻",
          "穿越",
          "冒险",
          "推理",
          "武侠",
          "格斗",
          "战争",
          "热血",
          "搞笑",
          "大女主",
          "都市",
          "总裁",
          "后宫",
          "日常",
          "韩漫",
          "少年",
          "其它",
        ],

        // category或者search
        // 如果为category, 点击后将进入分类漫画页面, 使用下方的`categoryComics`加载漫画
        // 如果为search, 将进入搜索页面
        itemType: "category",

        // 若提供, 数量需要和`categories`一致, `categoryComics.load`方法将会收到此参数
        categoryParams: [
          "all",
          "lianai",
          "chunai",
          "gufeng",
          "yineng",
          "xuanyi",
          "juqing",
          "kehuan",
          "qihuan",
          "xuanhuan",
          "chuanyue",
          "mouxian",
          "tuili",
          "wuxia",
          "gedou",
          "zhanzheng",
          "rexie",
          "gaoxiao",
          "danuzhu",
          "dushi",
          "zongcai",
          "hougong",
          "richang",
          "hanman",
          "shaonian",
          "qita",
        ],
      },
    ],
    enableRankingPage: false,
  };

  /// 分类漫画页面, 即点击分类标签后进入的页面
  categoryComics = {
    load: async (category, param, options, page) => {
      const { json } = await this.requestWithFailover(
        (origin) => {
          const params = {
            type: param || "all",
            region: (options && options[0]) || "all",
            state: (options && options[1]) || "all",
            filter: "*",
            page,
            limit: 36,
            language: this.lang,
            __amp_source_origin: origin,
          };
          const query = Object.keys(params)
            .map((key) => encodeURIComponent(key) + "=" + encodeURIComponent(params[key]))
            .join("&");
          return `/api/bzmhq/amp_comic_list?${query}`;
        },
        {
          expectJson: true,
          validator: (j) => j && Array.isArray(j.items),
        }
      );
      let maxPage = null;
      if (!json.next) {
        maxPage = page;
      }
      return {
        comics: json.items.map((e) => this.parseJsonComic(e)),
        maxPage: maxPage,
      };
    },
    // 提供选项
    optionList: [
      {
        options: ["all-全部", "cn-国漫", "jp-日本", "kr-韩国", "en-欧美"],
      },
      {
        options: ["all-全部", "serial-连载中", "pub-已完结"],
      },
    ],
  };

  /// 搜索
  search = {
    load: async (keyword, options, page) => {
      const q = String(keyword || "").trim();
      if (!q) {
        return { comics: [], maxPage: 1 };
      }
      const { res } = await this.requestWithFailover(
        `/search?q=${encodeURIComponent(q)}`,
        {
          validator: (body) => typeof body === "string" && body.includes("<html"),
        }
      );
      let document = new HtmlDocument(res.body);
      let comics = document
        .querySelectorAll("div.comics-card")
        .map((e) => this.parseComic(e))
        .filter(Boolean);
      return {
        comics: comics,
        maxPage: 1,
      };
    },

    // 提供选项
    optionList: [],
  };

  /// 收藏
  favorites = {
    /// 是否为多收藏夹
    multiFolder: false,
    /// 添加或者删除收藏
    addOrDelFavorite: async (comicId, folderId, isAdding) => {
      const path = !isAdding
        ? `/user/operation_v2?op=del_bookmark&comic_id=${encodeURIComponent(comicId)}`
        : `/user/operation_v2?op=set_bookmark&comic_id=${encodeURIComponent(comicId)}&chapter_slot=0`;
      const { res } = await this.requestWithFailover(path, { method: "POST" });
      if (this.isSigninPage(res.body)) {
        throw "未登录或登录已失效，请重新登录账号";
      }
      return "ok";
    },
    // 加载收藏夹, 仅当multiFolder为true时有效
    // 当comicId不为null时, 需要同时返回包含该漫画的收藏夹
    loadFolders: null,
    /// 加载漫画
    loadComics: async (page, folder) => {
      const { res } = await this.requestWithFailover("/user/my_bookshelf", {
        validator: (body) => typeof body === "string" && body.length > 0,
      });
      if (this.isSigninPage(res.body)) {
        throw "未登录或登录已失效，请重新登录账号";
      }
      let document = new HtmlDocument(res.body);
      const parseBookshelfComic = (e) => {
        let linkEl = e.querySelector("h4 > a");
        if (!linkEl) return null;
        let title = (linkEl.text || "").trim();
        let url = (linkEl.attributes && linkEl.attributes["href"]) || "";
        let id = url.split("/").filter(Boolean).pop() || "";
        if (!id) return null;

        let author = "";
        let description = "";
        let ul = e.querySelector("div.info > ul");
        if (ul && ul.children) {
          for (let j = 0; j < ul.children.length; j++) {
            let text = (ul.children[j].text || "").trim();
            if (!author && text.includes("作者")) {
              let parts = text.split(/[：:]/);
              author = parts.length > 1 ? parts[parts.length - 1].trim() : text;
            }
            if (!description && (text.includes("最新") || text.includes("章节") || text.includes("章節"))) {
              description = text;
            }
          }
        }
        let imgEl = e.querySelector("amp-img");
        let cover = imgEl && imgEl.attributes ? (imgEl.attributes["src"] || "") : "";
        return {
          id: id,
          title: title,
          subTitle: author,
          description: description,
          cover: cover,
        };
      };
      let comics = document
        .querySelectorAll("div.bookshelf-items")
        .map(parseBookshelfComic)
        .filter(Boolean);
      return {
        comics: comics,
        maxPage: 1,
      };
    },
  };

  rewriteChapterImageUrl(rawUrl) {
    let imgUrl = String(rawUrl || "").trim();
    if (!imgUrl) return "";
    if (imgUrl.startsWith("//")) {
      imgUrl = "https:" + imgUrl;
    }
    const match = imgUrl.match(/^(https?:\/\/)?([^/\s:]+)(:\d+)?(\/[a-z]comic\/.*)/);
    if (!match) return imgUrl;

    let cdnSetting = "";
    try {
      cdnSetting = String(this.loadSetting("cdn_domains") || "").trim();
    } catch (_) {}
    if (Baozi.DEAD_CDN_DOMAINS.includes(cdnSetting)) {
      cdnSetting = "";
    }

    let quality = this.settings.image_quality.default;
    try {
      const savedQuality = this.loadSetting("image_quality");
      if (savedQuality !== undefined && savedQuality !== null) {
        quality = String(savedQuality).trim();
      }
    } catch (_) {}

    const protocol = match[1] || "https://";
    const domain = cdnSetting || match[2];
    const port = cdnSetting ? "" : (match[3] || "");
    return `${protocol}${domain}${port}${quality}${match[4]}`;
  }

  /// 单个漫画相关
  comic = {
    // 加载漫画信息
    loadInfo: async (id) => {
      const { res } = await this.requestWithFailover(`/comic/${id}`, {
        validator: (body) =>
          typeof body === "string" && body.includes("comics-detail__title"),
      });
      let document = new HtmlDocument(res.body);

      let titleEl = document.querySelector(".comics-detail__title");
      let title = titleEl && titleEl.text ? titleEl.text.trim() : "";
      let coverEl =
        document.querySelector("div.l-content > div > div > amp-img") ||
        document.querySelector("div.l-content amp-img") ||
        document.querySelector("amp-img");
      let cover = coverEl && coverEl.attributes ? (coverEl.attributes["src"] || "") : "";
      let authorEl = document.querySelector(".comics-detail__author");
      let author = authorEl && authorEl.text ? authorEl.text.trim() : "";
      let tags = (document.querySelectorAll("div.tag-list > span") || [])
        .map((e) => (e && e.text ? e.text.trim() : ""))
        .filter((e) => e !== "");

      let updateTime = document
        .querySelector("div.supporting-text > div > span > em")
        ?.text?.trim()
        .replace("(", "")
        .replace(")", "");
      if (!updateTime) {
        const getLastChapterText = () => {
          const containers = [
            ...document.querySelectorAll(
              "#chapter-items, #chapters_other_list"
            ),
          ];
          let allChapters = [];
          containers.forEach((container) => {
            const chs = container.querySelectorAll(".comics-chapters > a");
            allChapters.push(...Array.from(chs));
          });
          const lastChapter = allChapters[allChapters.length - 1];
          return (
            lastChapter?.querySelector("div > span")?.text?.trim() ||
            "暂无更新信息"
          );
        };
        updateTime = getLastChapterText();
      }

      let descEl = document.querySelector(".comics-detail__desc");
      let description = descEl && descEl.text ? descEl.text.trim() : "";

      let chapters = new Map();
      let fallbackIdx = 0;
      const addChapterAnchor = (anchor) => {
        if (!anchor) return;
        const span = anchor.querySelector("div > span") || anchor.querySelector("span");
        const chTitle = (span && span.text ? span.text : anchor.text || "").trim();
        if (!chTitle) return;
        const href = (anchor.attributes && anchor.attributes["href"]) || "";
        const secMatch = href.match(/[?&]section_slot=(\d+)/);
        const slotMatch = href.match(/[?&]chapter_slot=(\d+)/);
        let key;
        if (slotMatch) {
          const sec = secMatch ? secMatch[1] : "0";
          key = sec === "0" ? slotMatch[1] : `${sec}_${slotMatch[1]}`;
        } else {
          key = fallbackIdx.toString();
        }
        chapters.set(key, chTitle);
        fallbackIdx++;
      };

      for (let a of document.querySelectorAll(
        "div#chapter-items > div.comics-chapters > a"
      )) {
        addChapterAnchor(a);
      }
      for (let a of document.querySelectorAll(
        "div#chapters_other_list > div.comics-chapters > a"
      )) {
        addChapterAnchor(a);
      }
      if (chapters.size === 0) {
        // 短篇漫画页面无 #chapter-items 时，倒序章节列表反转为正序
        const anchors = Array.from(
          document.querySelectorAll("div.comics-chapters > a")
        ).reverse();
        for (let a of anchors) {
          addChapterAnchor(a);
        }
      }

      let recommend = [];
      for (let c of document.querySelectorAll("div.recommend--item")) {
        if (c.querySelectorAll("div.tag-comic").length > 0) {
          let rTitleEl = c.querySelector("span");
          let rCoverEl = c.querySelector("amp-img");
          let rLinkEl = c.querySelector("a");
          let rHref = rLinkEl && rLinkEl.attributes ? rLinkEl.attributes["href"] : "";
          let rId = rHref ? rHref.split("/").filter(Boolean).pop() : "";
          if (!rId) continue;
          recommend.push({
            id: rId,
            title: rTitleEl && rTitleEl.text ? rTitleEl.text.trim() : "",
            cover: rCoverEl && rCoverEl.attributes ? (rCoverEl.attributes["src"] || "") : "",
          });
        }
      }

      let updateDate = String(updateTime || "")
        .replace(/年/g, "-")
        .replace(/月/g, "-")
        .replace(/日/g, "");

      const tagMap = {};
      if (author) tagMap["作者"] = [author];
      if (tags.length > 0) tagMap["标签"] = tags;

      return new ComicDetails({
        title: title,
        cover: cover,
        description: description,
        tags: tagMap,
        chapters: chapters,
        recommend: recommend,
        updateTime: updateDate,
      });
    },

    loadEp: async (comicId, epId) => {
      const slotKey = String(epId).includes("_") ? String(epId) : `0_${epId}`;
      const images = [];
      const seen = new Set();
      const pushImage = (rawUrl) => {
        const rewritten = this.rewriteChapterImageUrl(rawUrl);
        if (rewritten && !seen.has(rewritten)) {
          seen.add(rewritten);
          images.push(rewritten);
        }
      };

      // 1. 优先使用 App 端接口（单次请求返回完整章节图片）
      try {
        const appUrl = `https://appcn.baozimh.com/baozimhapp/comic/chapter/${comicId}/${slotKey}.html`;
        const res = await Network.get(appUrl, {
          "User-Agent": Baozi.BROWSER_UA,
          Referer: "https://appcn.baozimh.com/",
        });
        if (res && res.status === 200 && res.body) {
          const doc = new HtmlDocument(res.body);
          const imageNodes = doc.querySelectorAll(".comic-contain > .chapter-img");
          imageNodes.forEach((imgNode) => {
            const imgEl = imgNode.querySelector(".comic-contain__item");
            const imgUrl =
              imgEl && imgEl.attributes
                ? (imgEl.attributes["data-src"] || imgEl.attributes["src"])
                : "";
            if (imgUrl) pushImage(imgUrl);
          });
        }
      } catch (_) {}

      // 2. 若 App 接口失败或未解析出图片，自动回退到镜像网页分页拉取
      if (images.length === 0) {
        let nextPath = `/comic/chapter/${comicId}/${slotKey}.html`;
        const visited = new Set();
        for (let pageGuard = 0; pageGuard < 30 && nextPath && !visited.has(nextPath); pageGuard++) {
          visited.add(nextPath);
          const { res } = await this.requestWithFailover(nextPath, {
            validator: (body) => typeof body === "string" && body.includes("comic-contain"),
          });
          const doc = new HtmlDocument(res.body);
          const ampImgs = doc.querySelectorAll(".comic-contain amp-img");
          ampImgs.forEach((imgEl) => {
            const src =
              imgEl && imgEl.attributes
                ? (imgEl.attributes["src"] || imgEl.attributes["data-src"])
                : "";
            if (src && /\/[a-z]comic\//.test(src)) pushImage(src);
          });

          // 查找同章节下一页（如 0_0_2.html -> 0_0_3.html）
          let foundNext = null;
          const nextNum = pageGuard + 2;
          const exactNextPattern = new RegExp(`(/comic/chapter/[^?#"]*/${slotKey}_${nextNum}\\.html)`);
          const anySubPattern = new RegExp(`(/comic/chapter/[^?#"]*/${slotKey}_\\d+\\.html)`, "g");
          const nextLink = doc.querySelector("a#next-chapter");
          const nextHref = nextLink && nextLink.attributes ? nextLink.attributes["href"] : "";
          const exactMatch = String(nextHref).match(exactNextPattern) || String(res.body).match(exactNextPattern);
          if (exactMatch && !visited.has(exactMatch[1])) {
            foundNext = exactMatch[1];
          } else {
            let m;
            while ((m = anySubPattern.exec(String(res.body)))) {
              if (!visited.has(m[1])) {
                foundNext = m[1];
                break;
              }
            }
          }
          nextPath = foundNext;
        }
      }

      if (images.length === 0) {
        throw "未能加载章节图片，请稍后重试或切换主域名/图床。";
      }
      return { images: images };
    },
  };
}
