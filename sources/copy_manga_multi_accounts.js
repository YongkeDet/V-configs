class CopyManga extends ComicSource {

    name = "拷贝漫画(多账号)"

    key = "copy_manga_multi_accounts"

    version = "1.4.5"

    minAppVersion = "1.6.0"

    url = "https://raw.githubusercontent.com/YongkeDet/V-configs/main/sources/copy_manga_multi_accounts.js"

    async getReqID() {
        if (this.copyRegion === "0") {
            return "";
        }
        const reqIdUrl = "https://marketing.aiacgn.com/api/v2/adopr/query3/?format=json&ident=200100001";
        let reqId = "";
        try {
            const response = await this.networkGet(reqIdUrl, this.headers);

            if (response.status === 200) {
                const data = JSON.parse(response.body);
                reqId = data.results.request_id;
            }
        } catch (e) {
        }
        return reqId;
    }

    get headers() {
        return this._headersForToken(this.loadData("account_token_0"));
    }

    _headersForToken(token) {
        let version = CopyManga.defaultCopyVersion;
        let secret = "M2FmMDg1OTAzMTEwMzJlZmUwNjYwNTUwYTA1NjNhNTM=";

        let now = new Date(Date.now());
        let year = now.getFullYear();
        let month = (now.getMonth() + 1).toString().padStart(2, '0');
        let day = now.getDate().toString().padStart(2, '0');
        let ts = Math.floor(now.getTime() / 1000).toString();

        if (!token) {
            token = "";
        } else {
            token = " " + token;
        }

        let sig = Convert.hmacString(
            Convert.decodeBase64(secret),
            Convert.encodeUtf8(ts),
            "sha256"
        );

        return {
            "User-Agent": `COPY/${version}`,
            "source": "copyApp",
            "deviceinfo": this.deviceinfo,
            "dt": `${year}.${month}.${day}`,
            "platform": "3",
            "referer": `com.copymanga.app-${version}`,
            "version": version,
            "device": this.device,
            "pseudoid": this.pseudoid,
            "Accept": "application/json",
            "region": this.copyRegion,
            "authorization": `Token${token}`,
            "umstring": "b4c89ca4104ea9a97750314d791520ac",
            "x-auth-timestamp": ts,
            "x-auth-signature": sig,
        };
    }

    static defaultCopyVersion = "3.0.9"

    // static defaultCopyPlatform = "2"

    static defaultCopyRegion = "0"

    static defaultImageQuality = "1500"

    static defaultApiUrl = 'api.copy2000.online'

    static searchApi = "/api/kb/web/searchb/comics"

    get deviceinfo() {
        let info = this.loadData("_deviceinfo");
        if (!info) {
            info = CopyManga.generateDeviceInfo();
            this.saveData("_deviceinfo", info);
        }
        return info;
    }

    get device() {
        let dev = this.loadData("_device");
        if (!dev) {
            dev = CopyManga.generateDevice();
            this.saveData("_device", dev);
        }
        return dev;
    }

    get pseudoid() {
        let pid = this.loadData("_pseudoid");
        if (!pid) {
            pid = CopyManga.generatePseudoid();
            this.saveData("_pseudoid", pid);
        }
        return pid;
    }

    // get copyVersion() {
    //     return this.loadSetting('version')
    // }

    // get copyPlatform() {
    // return this.loadSetting('platform')
    // }

    static generateDeviceInfo() {
        return `${randomInt(1000000, 9999999)}V-${randomInt(1000, 9999)}`;
    }

    static generateDevice() {
        function randCharA() {
            return String.fromCharCode(65 + randomInt(0, 25));
        }
        function randDigit() {
            return String.fromCharCode(48 + randomInt(0, 9));
        }
        return (
            randCharA() +
            randCharA() +
            randDigit() +
            randCharA() + "." +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() +
            randDigit() + "." +
            randDigit() +
            randDigit() +
            randDigit()
        );
    }

    static generatePseudoid() {
        const chars = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
        let pseudoid = '';
        for (let i = 0; i < 16; i++) {
            pseudoid += chars.charAt(randomInt(0, chars.length - 1));
        }
        return pseudoid;
    }

    // 清除已保存的设备信息, 下次构造请求头时会重新生成
    clearDeviceInfo() {
        this.deleteData("_deviceinfo");
        this.deleteData("_device");
        this.deleteData("_pseudoid");
    }

    // 每次网络请求结束后调用; 若开启了对应设置则自动清除设备信息
    afterRequest() {
        if (this.loadSetting('auto_clear_device_info') === true) {
            this.clearDeviceInfo();
        }
    }

    async networkGet(url, headers) {
        try {
            return await Network.get(url, headers);
        } finally {
            this.afterRequest();
        }
    }

    async networkPost(url, headers, data) {
        try {
            return await Network.post(url, headers, data);
        } finally {
            this.afterRequest();
        }
    }

    get apiUrl() {
        let host = this.loadSetting('base_url');
        if (typeof host !== "string" || !host.trim()) {
            host = CopyManga.defaultApiUrl;
        }
        host = host.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
        return `https://${host}`;
    }

    get copyRegion() {
        return this.loadSetting('region') || CopyManga.defaultCopyRegion
    }

    get imageQuality() {
        return this.loadSetting('image_quality') || CopyManga.defaultImageQuality
    }

    init() {
        // 用于储存 { 作者名 : 英文参数 }
        this.author_path_word_dict = {}
        this._clearMergeState();
        this.refreshSearchApi()
        this.refreshAppApi()
    }

    /// 主账号（用于评论、看漫画）
    account = {
        login: async (account, pwd) => {
            let salt = randomInt(1000, 9999)
            let base64 = Convert.encodeBase64(Convert.encodeUtf8(`${pwd}-${salt}`))
            let res = await Network.post(
                `${this.apiUrl}/api/v3/login`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8"
                },
                `username=${account}&password=${base64}\n&salt=${salt}&authorization=Token+`
            );
            if (res.status === 200) {
                let data = JSON.parse(res.body)
                let token = data.results.token
                this.saveData('account_token_0', token)
                return "ok"
            } else {
                throw `Invalid Status Code ${res.status}`
            }
        },
        logout: () => {
            this.deleteData('account_token_0');
        },
        registerWebsite: null
    }

    /// explore pages
    explore = [
        {
            title: "拷贝漫画(多账号)",
            type: "singlePageWithMultiPart",
            load: async () => {
                let dataStr = await Network.get(
                    `${this.apiUrl}/api/v3/h5/homeIndex`,
                    this.headers
                )

                if (dataStr.status !== 200) {
                    throw `Invalid status code: ${dataStr.status}`
                }

                let data = JSON.parse(dataStr.body)

                function parseComic(comic) {
                    if (comic["comic"] !== null && comic["comic"] !== undefined) {
                        comic = comic["comic"]
                    }
                    let tags = []
                    if (comic["theme"] !== null && comic["theme"] !== undefined) {
                        tags = comic["theme"].map(t => t["name"])
                    }
                    let author = null

                    if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                        author = comic["author"][0]["name"]
                    }

                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags
                    }
                }

                let res = {}
                res["推荐"] = data["results"]["recComics"]["list"].map(parseComic)
                res["热门"] = data["results"]["hotComics"].map(parseComic)
                res["最新"] = data["results"]["newComics"].map(parseComic)
                res["完结"] = data["results"]["finishComics"]["list"].map(parseComic)
                res["今日排行"] = data["results"]["rankDayComics"]["list"].map(parseComic)
                res["本周排行"] = data["results"]["rankWeekComics"]["list"].map(parseComic)
                res["本月排行"] = data["results"]["rankMonthComics"]["list"].map(parseComic)

                return res
            }
        }
    ]

    static category_param_dict = {
        "全部": "",
        "愛情": "aiqing",
        "歡樂向": "huanlexiang",
        "冒險": "maoxian",
        "奇幻": "qihuan",
        "百合": "baihe",
        "校园": "xiaoyuan",
        "科幻": "kehuan",
        "東方": "dongfang",
        "耽美": "danmei",
        "生活": "shenghuo",
        "格鬥": "gedou",
        "轻小说": "qingxiaoshuo",
        "悬疑": "xuanyi",
        "其他": "qita",
        "神鬼": "shengui",
        "职场": "zhichang",
        "TL": "teenslove",
        "萌系": "mengxi",
        "治愈": "zhiyu",
        "長條": "changtiao",
        "四格": "sige",
        "节操": "jiecao",
        "舰娘": "jianniang",
        "竞技": "jingji",
        "搞笑": "gaoxiao",
        "伪娘": "weiniang",
        "热血": "rexue",
        "励志": "lizhi",
        "性转换": "xingzhuanhuan",
        "彩色": "COLOR",
        "後宮": "hougong",
        "美食": "meishi",
        "侦探": "zhentan",
        "AA": "aa",
        "音乐舞蹈": "yinyuewudao",
        "魔幻": "mohuan",
        "战争": "zhanzheng",
        "历史": "lishi",
        "异世界": "yishijie",
        "惊悚": "jingsong",
        "机战": "jizhan",
        "都市": "dushi",
        "穿越": "chuanyue",
        "恐怖": "kongbu",
        "C100": "comiket100",
        "重生": "chongsheng",
        "C99": "comiket99",
        "C101": "comiket101",
        "C97": "comiket97",
        "C96": "comiket96",
        "生存": "shengcun",
        "宅系": "zhaixi",
        "武侠": "wuxia",
        "C98": "C98",
        "C95": "comiket95",
        "FATE": "fate",
        "转生": "zhuansheng",
        "無修正": "Uncensored",
        "仙侠": "xianxia",
        "LoveLive": "loveLive"
    }

    category = {
        title: "拷贝漫画(多账号)",
        parts: [
            {
                name: "拷贝漫画(多账号)",
                type: "fixed",
                categories: ["排行"],
                categoryParams: ["ranking"],
                itemType: "category"
            },
            {
                name: "主题",
                type: "fixed",
                categories: Object.keys(CopyManga.category_param_dict),
                categoryParams: Object.values(CopyManga.category_param_dict),
                itemType: "category"
            }
        ]
    }

    categoryComics = {
        load: async (category, param, options, page) => {
            let category_url;
            // 分类-排行
            if (category === "排行" || param === "ranking") {
                category_url = `${this.apiUrl}/api/v3/ranks?limit=30&offset=${(page - 1) * 30}&_update=true&type=1&audience_type=${options[0]}&date_type=${options[1]}`
            } else {
                // 分类-主题
                if (category !== undefined && category !== null) {
                    // 若传入category，则转化为对应param
                    param = CopyManga.category_param_dict[category] || "";
                }
                options = options.map(e => e.replace("*", "-"))
                category_url = `${this.apiUrl}/api/v3/comics?limit=30&offset=${(page - 1) * 30}&ordering=${options[1]}&theme=${param}&top=${options[0]}`
            }


            let res = await Network.get(
                category_url,
                this.headers
            )
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }

            let data = JSON.parse(res.body)

            function parseComic(comic) {
                //判断是否是漫画排名格式
                let sort = null
                let popular = 0
                let rise_sort = 0;
                if (comic["sort"] !== null && comic["sort"] !== undefined) {
                    sort = comic["sort"]
                    rise_sort = comic["rise_sort"]
                    popular = comic["popular"]
                }

                if (comic["comic"] !== null && comic["comic"] !== undefined) {
                    comic = comic["comic"]
                }
                let tags = []
                if (comic["theme"] !== null && comic["theme"] !== undefined) {
                    tags = comic["theme"].map(t => t["name"])
                }
                let author = null
                let author_num = 0
                if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                    author = comic["author"][0]["name"]
                    author_num = comic["author"].length
                }

                //如果是漫画排名，则描述为 排名(+升降箭头)+作者+人气
                if (sort !== null) {
                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags,
                        description: `${sort} ${rise_sort > 0 ? '▲' : rise_sort < 0 ? '▽' : '-'}\n` +
                            `${author_num > 1 ? `${author} 等${author_num}位` : author}\n` +
                            `🔥${(popular / 10000).toFixed(1)}W`
                    }
                    //正常情况的描述为更新时间
                } else {
                    return {
                        id: comic["path_word"],
                        title: comic["name"],
                        subTitle: author,
                        cover: comic["cover"],
                        tags: tags,
                        description: comic["datetime_updated"]
                    }
                }
            }

            return {
                comics: data["results"]["list"].map(parseComic),
                maxPage: (data["results"]["total"] - (data["results"]["total"] % 21)) / 21 + 1
            }
        },
        optionList: [
            {
                options: [
                    "-全部",
                    "japan-日漫",
                    "korea-韩漫",
                    "west-美漫",
                    "finish-已完结"
                ],
                notShowWhen: null,
                showWhen: Object.keys(CopyManga.category_param_dict)
            },
            {
                options: [
                    "*datetime_updated-时间倒序",
                    "datetime_updated-时间正序",
                    "*popular-热度倒序",
                    "popular-热度正序",
                ],
                notShowWhen: null,
                showWhen: Object.keys(CopyManga.category_param_dict)
            },
            {
                options: [
                    "male-男频",
                    "female-女频"
                ],
                notShowWhen: null,
                showWhen: ["排行"]
            },
            {
                options: [
                    "day-上升最快",
                    "week-最近7天",
                    "month-最近30天",
                    "total-總榜單"
                ],
                notShowWhen: null,
                showWhen: ["排行"]
            }
        ]
    }

    search = {
        load: async (keyword, options, page) => {
            let author;
            if (keyword.startsWith("作者:")) {
                author = keyword.substring("作者:".length).trim();
            }
            let res;
            // 通过onClickTag传入时有"作者:"前缀，处理这种情况
            if (author && author in this.author_path_word_dict) {
                let path_word = encodeURIComponent(this.author_path_word_dict[author]);
                res = await Network.get(
                    `${this.apiUrl}/api/v3/comics?limit=30&offset=${(page - 1) * 30}&ordering=-datetime_updated&author=${path_word}`,
                    this.headers
                )
            }
            // 一般的搜索情况
            else {
                let q_type = "";
                if (options && options[0]) {
                    q_type = options[0];
                }
                keyword = encodeURIComponent(keyword)
                let search_url = this.loadSetting('search_api') === "webAPI"
                    ? `${this.apiUrl}${CopyManga.searchApi}`
                    : `${this.apiUrl}/api/v3/search/comic`
                res = await Network.get(
                    `${search_url}?limit=30&offset=${(page - 1) * 30}&q=${keyword}&q_type=${q_type}`,
                    this.headers
                )
            }
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`
            }

            let data = JSON.parse(res.body)

            function parseComic(comic) {
                if (comic["comic"] !== null && comic["comic"] !== undefined) {
                    comic = comic["comic"]
                }
                let tags = []
                if (comic["theme"] !== null && comic["theme"] !== undefined) {
                    tags = comic["theme"].map(t => t["name"])
                }
                let author = null

                if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                    author = comic["author"][0]["name"]
                }

                return {
                    id: comic["path_word"],
                    title: comic["name"],
                    subTitle: author,
                    cover: comic["cover"],
                    tags: tags,
                    description: comic["datetime_updated"]
                }
            }

            return {
                comics: data["results"]["list"].map(parseComic),
                maxPage: (data["results"]["total"] - (data["results"]["total"] % 21)) / 21 + 1
            }
        },
        optionList: [
            {
                type: "select",
                options: [
                    "-全部",
                    "name-名称",
                    "author-作者",
                    "local-汉化组"
                ],
                label: "搜索选项"
            }
        ]
    }

    favorites = {
        multiFolder: true,
        singleFolderForSingleComic: true,

        loadFolders: async (comicId) => {
            let folders = new Map();
            folders.set("-1", "全部");
            folders.set("0", "主号");
            let subAccounts = JSON.parse(this.loadSetting('sub_accounts') || '[]');
            for (let i = 0; i < subAccounts.length; i++) {
                folders.set(String(i + 1), subAccounts[i].name);
            }

            let favorited = [];
            if (comicId) {
                favorited = await this._checkFavoriteAccounts(comicId);
            }

            return { folders, favorited };
        },

        addOrDelFavorite: async (comicId, folderId, isAdding) => {
            let token = this.loadData(`account_token_${folderId}`);
            if (folderId === "-1") throw "无法收藏到'全部'";
            if (!token) throw "未登录";

            let is_collect = isAdding ? 1 : 0;
            let headers = this._headersForToken(token);
            let reqId = await this.getReqID();
            let comicData = await Network.get(
                `${this.apiUrl}/api/v3/comic2/${comicId}?in_mainland=true&request_id=${reqId}&platform=3`,
                headers
            );
            if (comicData.status !== 200) {
                throw `Invalid status code: ${comicData.status}`;
            }
            let comic_id = JSON.parse(comicData.body).results.comic.uuid;
            let res = await Network.post(
                `${this.apiUrl}/api/v3/member/collect/comic`,
                {
                    ...headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `comic_id=${comic_id}&is_collect=${is_collect}&authorization=Token+${token}`
            );
            if (res.status === 401) {
                throw `Login expired`;
            }
            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }
            return "ok";
        },

        loadComics: async (page, folder) => {
            if (String(folder) === "-1") {
                return this._loadAllFavorites(page);
            }
            let token = this.loadData(`account_token_${folder}`);
            if (!token) throw "未登录";
            return this._loadSingleFavorites(token, page);
        }
    }

    async _loadSingleFavorites(token, page) {
        let ordering = this.loadSetting('favorites_ordering') || '-datetime_updated';
        let result = await this._fetchFavoritesPage(token, (page - 1) * 30, ordering);

        function parseComic(comic) {
            if (comic["comic"] !== null && comic["comic"] !== undefined) {
                comic = comic["comic"];
            }
            let tags = [];
            if (comic["theme"] !== null && comic["theme"] !== undefined) {
                tags = comic["theme"].map(t => t["name"]);
            }
            let author = null;
            if (Array.isArray(comic["author"]) && comic["author"].length > 0) {
                author = comic["author"][0]["name"];
            }
            return {
                id: comic["path_word"],
                title: comic["name"],
                subTitle: author,
                cover: comic["cover"],
                tags: tags,
                description: comic["datetime_updated"]
            };
        }

        return {
            comics: result.list.map(parseComic),
            maxPage: Math.ceil(result.total / 30)
        };
    }

    async _fetchFavoritesPage(token, offset, ordering, name) {
        let url = `${this.apiUrl}/api/v3/member/collect/comics?limit=30&offset=${offset}&free_type=1&ordering=${ordering}`;
        let res = await Network.get(url, this._headersForToken(token));
        if (res.status === 401) {
            throw `${name ? name + " " : ""}Login expired`;
        }
        if (res.status !== 200) {
            throw `Invalid status code: ${res.status}`;
        }
        let data = JSON.parse(res.body);
        return {
            list: data.results.list,
            total: data.results.total,
        };
    }

    async _checkFavoriteAccounts(comicId) {
        let subAccounts = JSON.parse(this.loadSetting('sub_accounts') || '[]');
        // 主号 (index 0) + 附属号 (index 1..n)
        let totalAccounts = 1 + subAccounts.length;
        let checks = [];
        for (let i = 0; i < totalAccounts; i++) {
            checks.push((async () => {
                let token = this.loadData(`account_token_${i}`);
                if (!token) return null;
                try {
                    let headers = this._headersForToken(token);
                    let res = await Network.get(`${this.apiUrl}/api/v3/comic2/${comicId}/query`, headers);
                    if (res.status === 200) {
                        let data = JSON.parse(res.body);
                        if (data.results.collect != null) {
                            return String(i);
                        }
                    }
                } catch (e) {}
                return null;
            })());
        }
        let results = await Promise.all(checks);
        return results.filter(r => r !== null);
    }

    _clearMergeState() {
        this._mergeState = null;
    }

    async _initStreams() {
        let streams = [];
        // 主号
        let mainToken = this.loadData('account_token_0');
        if (mainToken) {
            streams.push({
                name: '主号',
                token: mainToken,
                eliminated: 0,
                total: -1,
            });
        }
        // 附属号
        let subAccounts = JSON.parse(this.loadSetting('sub_accounts') || '[]');
        for (let i = 0; i < subAccounts.length; i++) {
            let t = this.loadData(`account_token_${i + 1}`);
            if (!t) continue;
            streams.push({
                name: subAccounts[i].name,
                token: t,
                eliminated: 0,
                total: -1,
            });
        }
        let pageCache = {};
        let seen = new Set();
        for (let s of streams) {
            try {
                let result = await this._fetchFavoritesPage(s.token, 0, '-datetime_updated', s.name);
                s.total = result.total;
                if (!pageCache[s.token]) pageCache[s.token] = {};
                pageCache[s.token][1] = result.list;
            } catch (e) {
                UI.showMessage(`${s.name}: ${e}`);
                s.total = 0;
            }
            await new Promise(r => setTimeout(r, 500));
        }
        this._mergeState = { streams, pageCache, seen };
    }

    /**
     * 获取某账号第 pageNo 页（1-based），自动缓存
     */
    async _getPage(token, pageNo) {
        let pc = this._mergeState.pageCache;
        if (!pc[token]) pc[token] = {};
        let cached = pc[token][pageNo];
        if (cached) return cached;
        let result = await this._fetchFavoritesPage(token, (pageNo - 1) * 30, '-datetime_updated', '');
        pc[token][pageNo] = result.list;
        return result.list;
    }

    /**
     * 一种针对分页访问代价高昂的多个降序流，以比例分配跳跃步长、分治排除的方式快速定位全局第 k 大元素的多路选择算法。
     * @param {Array} streams - [{ eliminated, total, token }]
     * @param {number} k - 1-based 全局目标排名
     * @returns {Object|null} 第 K 大元素，超出范围返回 null
     */
    async _proportionalFindKth(streams, k) {
        const PAGE_SIZE = 30;

        while (true) {
            let active = streams.filter(s => s.total > 0 && s.eliminated < s.total);
            if (active.length === 0) return null;

            let M = active.length;

            if (k === 1 || k - 1 < M) {
                let best = null;
                let bestDate = '';
                for (let s of active) {
                    let idx = s.eliminated;
                    let page = await this._getPage(s.token, Math.floor(idx / PAGE_SIZE) + 1);
                    let item = page[idx % PAGE_SIZE];
                    let dt = item.comic.datetime_updated || '';
                    if (!best || dt > bestDate) { best = { stream: s, item }; bestDate = dt; }
                }
                best.stream.eliminated++;
                if (k === 1) return best.item;
                k--;
                continue;
            }

            let totalRemaining = active.reduce((sum, s) => sum + s.total - s.eliminated, 0);
            let E = k - 1 - M;

            for (let s of active) {
                let remaining = s.total - s.eliminated;
                let bonus = Math.floor(E * remaining / totalRemaining);
                s._step = Math.min(remaining, 1 + bonus);
                s._probeIdx = s.eliminated + s._step - 1;
            }

            for (let s of active) {
                let pageNo = Math.floor(s._probeIdx / PAGE_SIZE) + 1;
                let wasCached = this._mergeState.pageCache[s.token] && this._mergeState.pageCache[s.token][pageNo];
                await this._getPage(s.token, pageNo);
                if (!wasCached) {
                    await new Promise(r => setTimeout(r, 500));
                }
            }

            let bestStream = null;
            let bestDate = '';
            for (let s of active) {
                let pageNo = Math.floor(s._probeIdx / PAGE_SIZE) + 1;
                let item = this._mergeState.pageCache[s.token][pageNo][s._probeIdx % PAGE_SIZE];
                let dt = item.comic.datetime_updated || '';
                if (!bestStream || dt > bestDate) { bestStream = s; bestDate = dt; }
            }

            bestStream.eliminated += bestStream._step;
            k -= bestStream._step;
        }
    }

    async _loadAllFavorites(page) {
        if (page === 1) {
            this._clearMergeState();
        }
        if (!this._mergeState) {
            await this._initStreams();
        }

        for (let s of this._mergeState.streams) {
            s.eliminated = 0;
        }

        let skipCount = (page - 1) * 30 ;
        if (skipCount > 0) {
            await this._proportionalFindKth(this._mergeState.streams, skipCount);
        }

        let uniqueItems = [];
        for (let i = 0; i < 30; i++) {
            let item = await this._proportionalFindKth(this._mergeState.streams, 1);
            if (!item) break;
            if (!this._mergeState.seen.has(item.comic.uuid)) {
                this._mergeState.seen.add(item.comic.uuid);
                uniqueItems.push(item);
            }
        }

        function parseComic(item) {
            let comic = item.comic;
            let tags = [];
            if (comic.theme) {
                tags = comic.theme.map(t => t.name);
            }
            let author = null;
            if (Array.isArray(comic.author) && comic.author.length > 0) {
                author = comic.author[0].name;
            }
            return {
                id: comic.path_word,
                title: comic.name,
                subTitle: author,
                cover: comic.cover,
                tags: tags,
                description: comic.datetime_updated
            };
        }

        let sumTotal = this._mergeState.streams.reduce((s, st) => s + Math.max(0, st.total), 0);
        let maxPage = Math.max(1, Math.ceil(sumTotal / 30));

        return {
            comics: uniqueItems.map(parseComic),
            maxPage: maxPage
        };
    }

    // HTTP 200 也可能包含业务错误或空 results；临时限流与服务器错误最多重试两次。
    async requestComicData(path, label) {
        for (let attempt = 0; attempt < 3; attempt++) {
            let res = await this.networkGet(`${this.apiUrl}${path}`, this.headers);
            let data;
            try {
                data = JSON.parse(res.body);
            } catch (_) {
                data = null;
            }
            let message = typeof data?.message === "string" ? data.message.slice(0, 300) : "";
            let code = Number(data?.code);
            let rateLimited = (res.status === 210 || code === 210) &&
                /Expected available in|访问过于频繁|訪問過於頻繁|请求过于频繁|請求過於頻繁/i.test(message);
            let temporary = rateLimited || res.status === 429 || code === 429 ||
                [500, 502, 503, 504].includes(res.status);
            if (temporary && attempt < 2) {
                let wait = 1000 * (attempt + 1);
                let seconds = message.match(/Expected available in\s+(\d+(?:\.\d+)?)\s*seconds/i);
                let retryAfter = res.headers?.["retry-after"] || res.headers?.["Retry-After"];
                if (seconds) wait = Math.ceil(Number(seconds[1]) * 1000);
                else if (retryAfter && /^\d+$/.test(String(retryAfter))) wait = Number(retryAfter) * 1000;
                if (wait <= 60000) {
                    await new Promise(resolve => setTimeout(resolve, Math.max(1000, wait)));
                    continue;
                }
            }
            if (res.status !== 200 || (data?.code != null && code !== 200)) {
                let failureCode = res.status !== 200 ? res.status : data.code;
                throw new Error(`${label}失败 (${failureCode})${message ? "：" + message : ""}`);
            }
            if (!data || !data.results || typeof data.results !== "object") {
                throw new Error(`${label}返回空数据或无效数据，请重试或检查源的线路、API地址及登录状态`);
            }
            return data.results;
        }
    }

    async getChapterGroup(id, path, name) {
        let reqId = await this.getReqID();
        let eps = new Map();
        let offset = 0;
        let total = null;
        for (let page = 0; page < 1000; page++) {
            // 所有分页保留第一页的参数；缺少 in_mainland/request_id 会使长篇目录返回 210。
            let data = await this.requestComicData(
                `/api/v3/comic/${encodeURIComponent(id)}/group/${encodeURIComponent(path)}/chapters` +
                `?limit=100&offset=${offset}&in_mainland=true&request_id=${encodeURIComponent(reqId)}`,
                `章节分组「${name}」第${page + 1}页`
            );
            if (!Array.isArray(data.list)) {
                throw new Error(`章节分组「${name}」返回了无效列表`);
            }
            if (data.total != null && data.total !== "" &&
                Number.isInteger(Number(data.total)) && Number(data.total) >= 0) {
                total = Math.max(total ?? 0, Number(data.total));
            }
            if (data.offset != null && Number(data.offset) !== offset) {
                throw new Error(`章节分组「${name}」返回了错误分页，请重试`);
            }
            if (data.list.length === 0) {
                if (total !== null && offset < total) {
                    throw new Error(`章节分组「${name}」未完整返回 (${offset}/${total})，请重试`);
                }
                return eps;
            }
            let oldSize = eps.size;
            for (let chapter of data.list) {
                if (!chapter || typeof chapter.uuid !== "string" || !chapter.uuid) {
                    throw new Error(`章节分组「${name}」缺少章节ID，请重试`);
                }
                eps.set(chapter.uuid, chapter.name || "未命名章节");
            }
            if (eps.size === oldSize) {
                throw new Error(`章节分组「${name}」返回了重复分页，请重试`);
            }
            offset += data.list.length;
            if (total !== null && offset >= total) return eps;
        }
        throw new Error(`章节分组「${name}」超过分页上限，请重试`);
    }

    async getChapters(id, groups) {
        let entries = Object.entries(groups || {}).filter(([, group]) => group && typeof group === "object");
        if (entries.length === 0) entries = [["default", {path_word: "default", name: "默認"}]];
        let result = new Map();
        // 顺序请求，避免多版本、多分组漫画同时发送大量请求而触发限流。
        for (let [key, group] of entries) {
            if (group.count != null && group.count !== "" && Number(group.count) === 0) continue;
            let path = group.path_word || key;
            let name = group.name || path;
            if (result.has(name)) name = `${name}（${path}）`;
            result.set(name, await this.getChapterGroup(id, path, name));
        }
        if (this.isAppVersionAfter("1.3.0")) return result;
        let merged = new Map();
        for (let chapters of result.values()) {
            for (let [chapterId, title] of chapters) merged.set(chapterId, title);
        }
        return merged;
    }

    comic = {
        loadInfo: async (id) => {
            let getFavoriteStatus = async (id) => {
                try {
                    let favAccounts = await this._checkFavoriteAccounts(id);
                    return favAccounts.length > 0;
                } catch (e) {
                    console.log(`拷贝漫画(多账号)：${e}`);
                    return null;
                }
            };
            let reqId = await this.getReqID();
            let [data, isFavorite] = await Promise.all([
                this.requestComicData(
                    `/api/v3/comic2/${encodeURIComponent(id)}?in_mainland=true&request_id=${encodeURIComponent(reqId)}&platform=3`,
                    "漫画详情"
                ),
                getFavoriteStatus(id)
            ]);
            let comicData = data.comic;
            if (!comicData || !comicData.name) throw new Error("漫画详情缺少作品信息，请重试");
            let authorData = Array.isArray(comicData.author) ? comicData.author.filter(e => e?.name) : [];
            let authors = authorData.map(e => e.name);
            // author_path_word_dict长度限制为最大100
            if (!this.author_path_word_dict || Object.keys(this.author_path_word_dict).length > 100) {
                this.author_path_word_dict = {};
            }
            authorData.forEach(e => {
                if (e.path_word) this.author_path_word_dict[e.name] = e.path_word;
            });
            let tags = Array.isArray(comicData.theme) ? comicData.theme.map(e => e?.name).filter(Boolean) : [];
            let chapters = await this.getChapters(id, data.groups);
            return {
                title: comicData.name,
                cover: comicData.cover,
                description: comicData.brief || "",
                tags: {
                    "作者": authors,
                    "更新": [comicData.datetime_updated || ""],
                    "标签": tags,
                    "状态": comicData.status?.display ? [comicData.status.display] : [],
                },
                chapters: chapters,
                isFavorite: isFavorite,
                subId: comicData.uuid
            }
        },
        loadEp: async (comicId, epId) => {
            let attempt = 0;
            const maxAttempts = 5;
            let res;
            let data;

            while (attempt < maxAttempts) {
                try {
                    let reqId = await this.getReqID();
                    res = await Network.get(
                        `${this.apiUrl}/api/v3/comic/${comicId}/chapter2/${epId}?in_mainland=true&request_id=${reqId}`,
                        {
                            ...this.headers
                        }
                    );

                    if (res.status === 210) {
                        // 210 indicates too frequent access, extract wait time
                        let waitTime = 40000; // Default wait time 40s
                        try {
                            let responseBody = JSON.parse(res.body);
                            if (
                                responseBody.message &&
                                responseBody.message.includes("Expected available in")
                            ) {
                                let match = responseBody.message.match(/(\d+)\s*seconds/);
                                if (match && match[1]) {
                                    waitTime = parseInt(match[1]) * 1000;
                                }
                            }
                        } catch (e) {
                            console.log(
                                "Unable to parse wait time, using default wait time 40s"
                            );
                        }
                        console.log(`Chapter${epId} access too frequent, waiting ${waitTime / 1000}s`);
                        await new Promise((resolve) => setTimeout(resolve, waitTime));
                        throw "Retry";
                    }

                    if (res.status !== 200) {
                        throw `Invalid status code: ${res.status}`;
                    }

                    data = JSON.parse(res.body);
                    // console.log(data.results.chapter);
                    // Handle image link sorting
                    let imagesUrls = data.results.chapter.contents.map((e) => e.url);
                    let orders = data.results.chapter.words;

                    // Replace origin images urls to selected quality images urls
                    let hdImagesUrls = imagesUrls.map((url) =>
                        url.replace(/([./])c\d+x\.[a-zA-Z]+$/, `$1c${this.imageQuality}x.webp`)
                    )

                    let images = new Array(hdImagesUrls.length).fill(""); // Initialize an array with the same length as imagesUrls

                    // Arrange images according to orders
                    for (let i = 0; i < hdImagesUrls.length; i++) {
                        images[orders[i]] = hdImagesUrls[i];
                    }

                    return {
                        images: images,
                    };
                } catch (error) {
                    if (error !== "Retry") {
                        throw error;
                    }
                    attempt++;
                    if (attempt >= maxAttempts) {
                        throw error;
                    }
                }
            }
        },
        loadComments: async (comicId, subId, page, replyTo) => {
            let url = `${this.apiUrl}/api/v3/comments?comic_id=${subId}&limit=20&offset=${(page - 1) * 20}`;
            if (replyTo) {
                url = url + `&reply_id=${replyTo}&_update=true`;
            }
            let res = await Network.get(
                url,
                this.headers,
            );

            if (res.status !== 200) {
                if (res.status === 210) {
                    throw "210：注冊用戶一天可以發5條評論"
                }
                throw `Invalid status code: ${res.status}`;
            }

            let data = JSON.parse(res.body);

            let total = data.results.total;

            return {
                comments: data.results.list.map(e => {
                    return {
                        userName: replyTo ? `${e.user_name}  👉  ${e.parent_user_name}` : e.user_name, // 拷贝的回复页并没有楼中楼（所有回复都在一个response中），但会显示谁回复了谁。所以加上👉显示。
                        avatar: e.user_avatar,
                        content: e.comment,
                        time: e.create_at,
                        replyCount: e.count,
                        id: e.id,
                    }
                }),
                maxPage: (total - (total % 20)) / 20 + 1,
            }
        },
        sendComment: async (comicId, subId, content, replyTo) => {
            let token = this.loadData("account_token_0");
            if (!token) {
                throw "未登录"
            }
            if (!replyTo) {
                replyTo = '';
            }
            let res = await Network.post(
                `${this.apiUrl}/api/v3/member/comment`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `comic_id=${subId}&comment=${encodeURIComponent(content)}&reply_id=${replyTo}`,
            );

            if (res.status === 401) {
                error(`Login expired`);
                return;
            }

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            } else {
                return "ok"
            }
        },
        loadChapterComments: async (comicId, epId, page, replyTo) => {
            let url = `${this.apiUrl}/api/v3/roasts?chapter_id=${epId}&limit=20&offset=${(page - 1) * 20}`;
            let res = await Network.get(
                url,
                this.headers,
            );

            if (res.status !== 200) {
                throw `Invalid status code: ${res.status}`;
            }

            let data = JSON.parse(res.body);

            let total = data.results.total;

            return {
                comments: data.results.list.map(e => {
                    return {
                        userName: e.user_name,
                        avatar: e.user_avatar,
                        content: e.comment,
                        time: e.create_at,
                        replyCount: null,
                        id: null,
                    }
                }),
                maxPage: (total - (total % 20)) / 20 + 1,
            }
        },
        sendChapterComment: async (comicId, epId, content, replyTo) => {
            let token = this.loadData("account_token_0");
            if (!token) {
                throw "未登录"
            }
            let res = await Network.post(
                `${this.apiUrl}/api/v3/member/roast`,
                {
                    ...this.headers,
                    "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
                },
                `chapter_id=${epId}&roast=${encodeURIComponent(content)}`,
            );

            if (res.status === 401) {
                throw `Login expired`;
            }

            if (res.status !== 200) {
                if (res.status === 210) {
                    throw `210:评论过于频繁或评论内容过短过长`;
                }
                throw `Invalid status code: ${res.status}`;
            } else {
                return "ok"
            }
        },
        onClickTag: (namespace, tag) => {
            if (namespace === "标签") {
                return {
                    // 'search' or 'category'
                    action: 'category',
                    keyword: `${tag}`,
                    // {string?} only for category action
                    param: null,
                }
            }
            if (namespace === "作者") {
                return {
                    // 'search' or 'category'
                    action: 'search',
                    keyword: `${namespace}:${tag}`,
                    // {string?} only for category action
                    param: null,
                }
            }
            throw "未支持此类Tag检索"
        }
    }

    settings = {
        help: {
            title: "使用帮助",
            type: "callback",
            buttonText: "查看帮助",
            callback: () => {
                UI.showDialog("拷贝漫画多账号帮助",
`这是专门用于多账号浏览的拷贝漫画源版本。
主要用于解决拷贝单账号收藏数最多1000的缺点。
与"拷贝漫画"源共用一个key，所以不能共存（但是共享历史记录）。

• 主账号：通过APP标准登录入口登录，用于评论、看漫画
• 附属账号：在下方"附属账号列表"中配置，仅用于收藏合并

收藏排序说明：
受限于拷贝API，排序方式（收藏时间/阅读时间）只对单个账号收藏生效。
"全部"视图固定按更新时间排序。

附属账号配置格式：
[{"name":"显示名","username":"用户名","password":"密码"}]
密码以明文存储于设置中，请注意安全。`, [{text: "知道了", callback: () => {}}]);
            }
        },
        favorites_ordering: {
            title: "收藏排序方式",
            type: "select",
            options: [
                {
                    value: '-datetime_updated',
                    text: '更新时间'
                },
                {
                    value: '-datetime_modifier',
                    text: '收藏时间'
                },
                {
                    value: '-datetime_browse',
                    text: '阅读时间'
                }
            ],
            default: '-datetime_updated',
        },
        region: {
            title: "CDN线路",
            type: "select",
            options: [
                {
                    value: "1",
                    text: '大陆线路'
                },
                {
                    value: "0",
                    text: '海外线路'
                },
            ],
            default: CopyManga.defaultCopyRegion,
        },
        image_quality: {
            title: "图片质量",
            type: "select",
            options: [
                {
                    value: '800',
                    text: '低 (800)'
                },
                {
                    value: '1200',
                    text: '中 (1200)'
                },
                {
                    value: '1500',
                    text: '高 (1500)'
                }
            ],
            default: CopyManga.defaultImageQuality,
        },
        search_api: {
            title: "搜索方式",
            type: "select",
            options: [
                {
                    value: 'baseAPI',
                    text: '基础API'
                },
                {
                    value: 'webAPI',
                    text: '网页端API'
                }
            ],
            default: 'baseAPI'
        },
        base_url: {
            title: "API地址",
            type: "input",
            validator: '^(?!:\\/\\/)(?=.{1,253})([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\\.)+[a-zA-Z]{2,}$',
            default: CopyManga.defaultApiUrl,
        },
        clear_device_info: {
            title: "清除设备信息",
            type: "callback",
            buttonText: "点击清除设备信息",
            callback: () => {
                this.clearDeviceInfo();
                this.refreshAppApi();
            }
        },
        auto_clear_device_info: {
            title: "每次请求后自动清除设备信息",
            type: "switch",
            default: false,
        },
        sub_accounts: {
            title: "附属账号列表",
            type: "input",
            default: "[{\"name\":\"小号1\",\"username\":\"用户名1\",\"password\":\"密码1\"}]",
            description: "仅用于收藏合并。主账号请通过APP标准登录入口登录"
        },
        login_sub_accounts: {
            title: "登录附属账号",
            type: "callback",
            buttonText: "登录所有附属账号",
            callback: async () => {
                let subAccounts = JSON.parse(this.loadSetting('sub_accounts') || '[]');
                let ok = 0;
                for (let i = 0; i < subAccounts.length; i++) {
                    let acc = subAccounts[i];
                    let salt = randomInt(1000, 9999);
                    let base64 = Convert.encodeBase64(Convert.encodeUtf8(`${acc.password}-${salt}`));
                    let res = await Network.post(
                        `${this.apiUrl}/api/v3/login`,
                        {
                            ...this._headersForToken(""),
                            "Content-Type": "application/x-www-form-urlencoded;charset=utf-8"
                        },
                        `username=${acc.username}&password=${base64}\n&salt=${salt}&authorization=Token+`
                    );
                    if (res.status === 200) {
                        let data = JSON.parse(res.body);
                        this.saveData(`account_token_${i + 1}`, data.results.token);
                        ok++;
                    }
                }
                UI.showMessage(`附属账号登录: ${ok}/${subAccounts.length} 成功`);
            }
        },
        clear_sub_accounts: {
            title: "清除附属账号",
            type: "callback",
            buttonText: "清除所有附属账号TOKEN",
            callback: () => {
                let subAccounts = JSON.parse(this.loadSetting('sub_accounts') || '[]');
                for (let i = 0; i < subAccounts.length; i++) {
                    this.deleteData(`account_token_${i + 1}`);
                }
                UI.showMessage("已清除所有附属账号TOKEN");
            }
        },
        // version: {
        //     title: "拷贝版本（重启APP生效）",
        //     type: "input",
        //     default: CopyManga.defaultCopyVersion,
        // },
        // platform: {
        //     title: "平台代号（重启APP生效）",
        //     type: "input",
        //     validator: '^\\d+(?:\\.\\d+)*$',
        //     default: CopyManga.defaultCopyPlatform,
        // },
    }

    /**
     * Check if the current app version is after the target version
     * @param target {string} target version
     * @returns {boolean} true if the current app version is after the target version
     */
    isAppVersionAfter(target) {
        let current = APP.version
        let targetArr = target.split('.')
        let currentArr = current.split('.')
        for (let i = 0; i < 3; i++) {
            if (parseInt(currentArr[i]) < parseInt(targetArr[i])) {
                return false
            }
        }
        return true
    }

    async refreshSearchApi() {
        try {
            let url = "https://www.copy20.com/search"
            let res = await Network.get(url, {
                "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36"
            })
            if (res.status === 200 && res.body) {
                let match = res.body.match(/const countApi = "([^"]+)"/)
                if (match && match[1]) {
                    CopyManga.searchApi = match[1]
                }
            }
        } catch (_) {
            // Keep default searchApi when web endpoint is unreachable.
        }
    }

    async refreshAppApi() {
        const url = "https://api.copy-manga.com/api/v3/system/network2?platform=3"
        try {
            let res = await this.networkGet(url, this.headers);
            if (res.status === 200 && res.body) {
                let data = JSON.parse(res.body);
                let nextApi = data?.results?.api?.[0]?.[0];
                if (typeof nextApi === "string") {
                    nextApi = nextApi.trim().replace(/^https?:\/\//i, "").replace(/\/+$/, "");
                    if (
                        nextApi &&
                        !/^t66y\.com$/i.test(nextApi) &&
                        /^([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/.test(nextApi)
                    ) {
                        CopyManga.defaultApiUrl = nextApi;
                        if (this.settings?.base_url && typeof this.settings.base_url === "object") {
                            this.settings.base_url.default = nextApi;
                        }
                    }
                }
            }
        } catch (_) {
            // Keep defaultApiUrl when network2 discovery fails.
        }
    }
}
