/** @type {import('./_venera_.js')} */
class MH1234 extends ComicSource {
    // name of the source
    name = "漫画1234"

    // unique id of the source
    key = "mh1234"

    version = "1.1.0"

    minAppVersion = "1.4.0"

    // update url
    url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/mh1234.js"

    static DEFAULT_DOMAIN = "m.wmh1234.com"
    static MOBILE_UA = "Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/139.0.0.0 Mobile Safari/537.36"

    settings = {
        domains: {
            title: "域名",
            type: "input",
            default: MH1234.DEFAULT_DOMAIN
        }
    }

    get baseUrl() {
        let raw = this.loadSetting("domains");
        if (typeof raw !== "string" || !raw.trim()) {
            raw = MH1234.DEFAULT_DOMAIN;
        }
        let host = raw.trim().replace(/^https?:\/\//i, "").replace(/\/.*$/, "");
        // 兼容旧配置中残留的已停放域名 amh1234.com
        if (!host || /^(?:[a-z]+\.)?amh1234\.com$/i.test(host)) {
            host = MH1234.DEFAULT_DOMAIN;
        }
        return `https://${host}`;
    }

    get headers() {
        return {
            "User-Agent": MH1234.MOBILE_UA,
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
            "Referer": `${this.baseUrl}/`
        };
    }

    toAbsUrl(url, origin = this.baseUrl) {
        if (!url || typeof url !== "string") return "";
        let trimmed = url.trim().replace(/&amp;/g, "&");
        if (!trimmed || trimmed.includes("placeholder.svg")) return "";
        if (trimmed.startsWith("//")) return `https:${trimmed}`;
        if (/^https?:\/\//i.test(trimmed)) return trimmed;
        return `${origin}${trimmed.startsWith("/") ? "" : "/"}${trimmed}`;
    }

    extractComicId(href) {
        if (!href) return "";
        const m = String(href).match(/\/comic\/(\d+)\.html/i);
        return m ? m[1] : String(href);
    }

    parseComicListPage(html, page) {
        const doc = new HtmlDocument(html);
        try {
            const comics = [];
            for (let card of doc.querySelectorAll(".comic-card")) {
                const link = card.querySelector("a.comic-card__link") || card.querySelector("a");
                if (!link) continue;
                const href = link.attributes["href"] || "";
                const id = this.extractComicId(href);
                if (!id) continue;
                const titleEl = card.querySelector(".comic-card__title");
                const imgEl = card.querySelector("img.comic-card__image") || card.querySelector("img");
                const title = (titleEl?.text || imgEl?.attributes["alt"] || "").trim();
                const cover = this.toAbsUrl(imgEl?.attributes["data-src"] || imgEl?.attributes["src"] || "");
                const descEl = card.querySelector(".comic-card__desc") || card.querySelector(".comic-card__status");
                comics.push(new Comic({
                    id: id,
                    title: title,
                    cover: cover,
                    description: descEl ? descEl.text.trim() : ""
                }));
            }

            let maxPage = page || 1;
            const pageLinks = doc.querySelectorAll(".pagination-wrapper a");
            let hasNext = false;
            for (let a of pageLinks) {
                const txt = (a.text || "").trim();
                if (txt.includes("下一页") || txt === ">") {
                    hasNext = true;
                }
                const href = a.attributes["href"] || "";
                const pm = href.match(/\/page\/(\d+)/);
                if (pm) {
                    const n = parseInt(pm[1], 10);
                    if (!isNaN(n) && n > maxPage) maxPage = n;
                }
            }
            if (hasNext && maxPage <= (page || 1)) {
                maxPage = (page || 1) + 1;
            }
            return { comics, maxPage };
        } finally {
            doc.dispose();
        }
    }

    // explore page list
    explore = [
        {
            title: "热门漫画",
            type: "multiPageComicList",
            load: async (page) => {
                const p = page || 1;
                const url = p > 1
                    ? `${this.baseUrl}/category/order/hits/page/${p}`
                    : `${this.baseUrl}/category/order/hits`;
                const res = await Network.get(url, this.headers);
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
                return this.parseComicListPage(res.body, p);
            }
        },
        {
            title: "最近更新",
            type: "multiPageComicList",
            load: async (page) => {
                const p = page || 1;
                const url = p > 1
                    ? `${this.baseUrl}/category/order/addtime/page/${p}`
                    : `${this.baseUrl}/category/order/addtime`;
                const res = await Network.get(url, this.headers);
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
                return this.parseComicListPage(res.body, p);
            }
        }
    ]

    // categories
    category = {
        title: "漫画1234",
        parts: [
            {
                name: "题材",
                type: "fixed",
                categories: [
                    "全部", "恋爱", "搞笑", "日漫", "其他", "热血", "都市", "国漫", "少女", "科幻",
                    "魔幻", "奇幻", "冒险", "生活", "韩漫", "纯爱", "少年", "校园", "耽美", "古风",
                    "剧情", "喜剧", "日常", "悬疑", "玄幻", "格斗", "穿越", "恐怖", "武侠", "灵异",
                    "大女主", "百合", "推理", "战斗", "治愈", "侦探", "竞技", "重生", "系统", "逆袭",
                    "短篇", "浪漫", "职场", "动作", "魔法", "后宫", "ABO", "体育", "青春", "总裁",
                    "霸总", "复仇", "架空", "西幻", "现代", "宫廷", "异能", "欧风", "神鬼", "蔷薇",
                    "美食", "欢乐向", "欧美", "唯美", "四格", "女神", "励志", "故事漫画", "战争", "脑洞",
                    "修真", "社会", "萌系", "高甜", "妖怪", "年下", "修仙", "轻小说", "末日", "怪物",
                    "历史", "改编", "游戏", "神仙", "神魔", "惊悚", "娱乐圈", "东方", "轻松", "权谋",
                    "宫斗", "SM", "同人", "多攻", "明星", "音乐", "仙侠", "机甲", "偶像", "虐心", "正能量"
                ],
                itemType: "category",
                categoryParams: [
                    "0", "17", "13", "240", "97", "6", "31", "257", "187", "8",
                    "69", "96", "7", "29", "209", "77", "204", "11", "16", "28",
                    "84", "380", "104", "18", "10", "94", "14", "19", "66", "26",
                    "172", "27", "112", "107", "67", "80", "23", "171", "173", "126",
                    "354", "100", "73", "21", "95", "15", "285", "132", "99", "170",
                    "9", "124", "25", "224", "222", "136", "108", "228", "74", "93",
                    "89", "70", "258", "65", "83", "226", "24", "60", "20", "90",
                    "12", "150", "85", "181", "177", "387", "178", "79", "175", "176",
                    "72", "188", "143", "174", "149", "117", "128", "86", "103", "137",
                    "161", "384", "22", "391", "75", "278", "82", "133", "201", "68", "283"
                ]
            }
        ],
        enableRankingPage: false,
    }

    /// category comic loading related
    categoryComics = {
        load: async (category, params, options, page) => {
            const p = page || 1;
            const genre = (params !== undefined && params !== null && String(params) !== "") ? String(params) : "0";
            const status = (options && options[0]) ? String(options[0]).split("-")[0] : "0";
            const sort = (options && options[1]) ? String(options[1]).split("-")[0] : "hits";
            let url = `${this.baseUrl}/category/tags/${encodeURIComponent(genre)}/finish/${encodeURIComponent(status)}/order/${encodeURIComponent(sort)}`;
            if (p > 1) {
                url += `/page/${p}`;
            }
            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            return this.parseComicListPage(res.body, p);
        },
        optionList: [
            {
                options: [
                    "0-全部",
                    "1-连载中",
                    "2-已完结"
                ]
            },
            {
                options: [
                    "hits-热门",
                    "addtime-更新",
                    "id-最新"
                ]
            }
        ]
    }

    /// search related
    search = {
        load: async (keyword, options, page) => {
            const p = page || 1;
            let url = `${this.baseUrl}/search/${encodeURIComponent(keyword)}`;
            if (p > 1) {
                url += `/page/${p}`;
            }
            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            return this.parseComicListPage(res.body, p);
        },
        optionList: [],
        enableTagsSuggestions: false,
    }

    /// single comic related
    comic = {
        loadInfo: async (id) => {
            const comicId = this.extractComicId(id);
            const url = /^https?:\/\//i.test(id)
                ? id
                : (String(id).startsWith("/") ? `${this.baseUrl}${id}` : `${this.baseUrl}/comic/${comicId}.html`);
            const res = await Network.get(url, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            const doc = new HtmlDocument(res.body);
            try {
                const title = (doc.querySelector("#mintWorkTitle")?.text || doc.querySelector("h2")?.text || "").trim();
                const coverEl = doc.querySelector(".mint-work-cover img") || doc.querySelector("meta[property='og:image']");
                const cover = this.toAbsUrl(
                    coverEl?.attributes["data-src"] || coverEl?.attributes["src"] || coverEl?.attributes["content"] || ""
                );
                const infoPs = doc.querySelectorAll(".mint-work-info p");
                const authorRaw = (infoPs[0]?.text || "").replace(/\s*著\s*$/, "").trim();
                const statusText = (infoPs[1]?.querySelector(".mint-tag")?.text || "").trim();
                let genreText = (infoPs[1]?.text || "").trim();
                if (statusText) {
                    genreText = genreText.replace(statusText, "").trim();
                }
                const tags = genreText ? genreText.split(/\s+/).filter(Boolean) : [];
                const updateMeta = (doc.querySelector(".mint-work-meta")?.text || "").trim();
                const descEl = doc.querySelector("#mintIntroPanel > div") || doc.querySelector("#mintIntroPanel");
                const description = (descEl?.text || "").trim();

                const chapterNodes = doc.querySelectorAll(".mint-chapter-grid a");
                const chapterPairs = [];
                for (let a of chapterNodes) {
                    const chTitle = (a.text || "").trim();
                    if (!chTitle || chTitle.includes("APP")) continue;
                    const href = a.attributes["href"] || "";
                    if (!href) continue;
                    chapterPairs.push([href, chTitle]);
                }
                // 站点目录默认倒序（最新在前），反转为正序便于连读
                chapterPairs.reverse();
                const chapters = new Map();
                for (let [chHref, chTitle] of chapterPairs) {
                    chapters.set(chHref, chTitle);
                }

                const recommend = [];
                for (let card of doc.querySelectorAll(".mint-cover-card")) {
                    const recHref = card.attributes["href"] || "";
                    const recId = this.extractComicId(recHref);
                    if (!recId || recId === comicId) continue;
                    const recTitle = (card.querySelector("h3")?.text || "").trim();
                    if (!recTitle) continue;
                    const recImg = card.querySelector("img");
                    const recCover = this.toAbsUrl(recImg?.attributes["data-src"] || recImg?.attributes["src"] || "");
                    recommend.push(new Comic({
                        id: recId,
                        title: recTitle,
                        cover: recCover
                    }));
                }

                return new ComicDetails({
                    title: title || "未知标题",
                    cover: cover,
                    description: description,
                    tags: {
                        "作者": authorRaw ? [authorRaw] : [],
                        "状态": statusText ? [statusText] : [],
                        "更新": updateMeta ? [updateMeta] : [],
                        "标签": tags
                    },
                    chapters: chapters,
                    recommend: recommend
                });
            } finally {
                doc.dispose();
            }
        },

        loadEp: async (comicId, epId) => {
            if (!epId || typeof epId !== "string") {
                throw "章节ID不能为空";
            }
            let chapterUrl;
            if (/^https?:\/\//i.test(epId)) {
                chapterUrl = epId;
            } else if (epId.startsWith("/")) {
                chapterUrl = `${this.baseUrl}${epId}`;
            } else if (epId.includes("_")) {
                // 兼容旧版 comicId_chapterId 格式
                const ids = epId.split("_");
                chapterUrl = `${this.baseUrl}/comic/${ids[0]}/${ids[1]}.html`;
            } else {
                chapterUrl = `${this.baseUrl}/comic/${this.extractComicId(comicId)}/${epId}.html`;
            }

            let res = await Network.get(chapterUrl, this.headers);
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            let html = res.body || "";
            let readerOrigin = this.baseUrl;

            // 处理阅读器 JS 跳转，例如 location.replace("https://reader.hqread.cc/r/...")
            const redirMatch = html.match(/replace\(["'](https?:\/\/[^"']+)["']\)/);
            if (redirMatch && redirMatch[1]) {
                const readerUrl = redirMatch[1];
                const originMatch = readerUrl.match(/^https?:\/\/[^/]+/i);
                if (originMatch) readerOrigin = originMatch[0];
                res = await Network.get(readerUrl, {
                    ...this.headers,
                    "Referer": chapterUrl
                });
                if (res.status !== 200) {
                    throw `Invalid status code: ${res.status}`;
                }
                html = res.body || "";
            }

            const doc = new HtmlDocument(html);
            try {
                const images = [];
                for (let img of doc.querySelectorAll("img.reader-image")) {
                    const src = this.toAbsUrl(img.attributes["data-src"] || img.attributes["src"] || "", readerOrigin);
                    if (src) images.push(src);
                }
                if (images.length === 0) {
                    throw "本章未解析到有效图片";
                }
                return { images };
            } finally {
                doc.dispose();
            }
        },

        onImageLoad: (url, comicId, epId) => {
            return {
                headers: {
                    "User-Agent": MH1234.MOBILE_UA,
                    "Referer": "https://reader.hqread.cc/"
                }
            };
        },

        onThumbnailLoad: (url) => {
            return {
                headers: {
                    "User-Agent": MH1234.MOBILE_UA,
                    "Referer": `${this.baseUrl}/`
                }
            };
        },

        enableTagsTranslate: false,
    }
}
