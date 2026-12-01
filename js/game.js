// ============================================================
//  JANKEN BATTLE ARENA
// ============================================================
$(function () {

    // ---------- 定数 ----------
    const HANDS = ["グー", "チョキ", "パー"];
    // キーの手が、値の手に勝つ
    const WINS_AGAINST = { "グー": "チョキ", "チョキ": "パー", "パー": "グー" };

    const MAX_LIFE = 5;
    const MAX_POINT = 10;
    const TURN_CAP = 5;      // 1ターンに使える BP+DP の合計の上限
    const CHARGE_AMOUNT = 3; // CHARGE で回復する BP / DP の量（LIFE を 1 消費）
    const ROUNDS_TO_WIN = 2;

    // CPUの性格：BP/DPを「残量の何割」使うかの範囲 [最小, 最大]
    // maxBp / maxDp：そのタイプが1ターンに使える BP / DP の上限
    // bp / dp：使える量（残量と上限の小さい方）のうち、何割を使うかの範囲 [最小, 最大]
    const PERSONALITIES = {
        aggressive: { name: "攻撃型", maxBp: 5, maxDp: 2, bp: [0.6, 1.0], dp: [0.0, 1.0] },
        defensive: { name: "防御型", maxBp: 2, maxDp: 5, bp: [0.0, 1.0], dp: [0.6, 1.0] },
        balanced: { name: "バランス型", maxBp: 3, maxDp: 3, bp: [0.3, 1.0], dp: [0.3, 1.0] },
        random: { name: "気まぐれ型", maxBp: 5, maxDp: 5, bp: [0.0, 1.0], dp: [0.0, 1.0] }
    };

    // 手のアイコン（線画SVG）
    const HAND_SVG = {
        "グー": '<svg class="ic ic-gu" viewBox="1.5 5 19 19" role="img" aria-label="グー"><path d="M4 9.75a1.75 1.75 0 0 1 3.5 0a1.75 1.75 0 0 1 3.5 0a1.75 1.75 0 0 1 3.5 0a1.75 1.75 0 0 1 3.5 0V16a5 5 0 0 1-5 5h-4a5 5 0 0 1-5-5Z"/><path d="M7.5 9.75v2"/><path d="M11 9.75v2"/><path d="M14.5 9.75v2"/><path d="M4 15h6.5a2 2 0 0 0 2-2"/></svg>',
        "チョキ": '<svg class="ic ic-choki" viewBox="2.3 2.2 19 19" role="img" aria-label="チョキ"><path d="M7.2 12.2L5.3 4.6a1.5 1.5 0 0 1 2.9-.8L10 11"/><path d="M10 11l.7 1 .7-1.2"/><path d="M11.4 10.8l2.2-6.9a1.5 1.5 0 0 1 2.85.95L14.4 11.4"/><path d="M14.4 11.4c.6-.8 2.2-.9 2.9-.1.7.7.9 1.5.9 2.3V16a5 5 0 0 1-5 5h-2.5a5 5 0 0 1-5-5v-1.4c0-1.2.6-2 1.5-2.4"/><path d="M14.6 14h3.6"/><path d="M5.7 15.2c1.8.2 3.8-.2 5.3-1.2"/></svg>',
        "パー": '<svg class="ic" viewBox="0 0 24 24" role="img" aria-label="パー"><path d="M18 11V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2"/><path d="M14 10V4a2 2 0 0 0-2-2a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>'
    };
    const HEART_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true" class="%CLS%"><path d="M12 21s-7.5-4.6-9.5-9.2C1.2 8.6 3.3 5 6.8 5c2 0 3.5 1.1 5.2 3 1.7-1.9 3.2-3 5.2-3 3.5 0 5.6 3.6 4.3 6.8C19.5 16.4 12 21 12 21z"/></svg>';

    // ---------- 状態 ----------
    let state = null;
    let busy = false;          // 演出中は操作を受け付けない
    let centerMode = "select"; // 中央パネル："select"（配分中）/ "result"（結果表示）
    let spinTimer = null;      // CPUの「??」スロット演出

    // ============================================================
    //  トロフィー
    // ============================================================
    const STORAGE_KEY = "jankenBattle.trophies.v1";
    const RANK_LABEL = { bronze: "BRONZE", silver: "SILVER", gold: "GOLD", platinum: "PLATINUM" };
    const RANK_ORDER = { bronze: 0, silver: 1, gold: 2, platinum: 3 }; // 一覧の並び順（ブロンズ→シルバー→ゴールド→プラチナ）
    const TYPE_TROPHY = { aggressive: "beatAggressive", defensive: "beatDefensive", balanced: "beatBalanced", random: "beatRandom" };
    const TROPHIES = [
        { id: "firstWin", rank: "bronze", name: "初陣の勝利", desc: "初めてゲームに勝つ" },
        { id: "beatAggressive", rank: "bronze", name: "攻撃型ハンター", desc: "攻撃型のCPUに初めて勝つ" },
        { id: "beatDefensive", rank: "bronze", name: "防御型ブレイカー", desc: "防御型のCPUに初めて勝つ" },
        { id: "beatBalanced", rank: "bronze", name: "バランスブレイカー", desc: "バランス型のCPUに初めて勝つ" },
        { id: "beatRandom", rank: "bronze", name: "カオスを制す者", desc: "気まぐれ型のCPUに初めて勝つ" },
        { id: "allTypes", rank: "gold", name: "全タイプ制覇", desc: "4種類すべてのCPUに勝つ" },
        { id: "streak3", rank: "silver", name: "連勝街道", desc: "ゲームに3連勝する" },
        { id: "streak5", rank: "gold", name: "無敗の王者", desc: "ゲームに5連勝する" },
        { id: "wins10", rank: "silver", name: "歴戦の勇者", desc: "通算10勝する" },
        { id: "straight", rank: "silver", name: "ストレート勝ち", desc: "2-0 でゲームに勝つ" },
        { id: "comeback", rank: "gold", name: "逆転の王", desc: "1ラウンド目を落としてからゲームに勝つ" },
        { id: "perfectRound", rank: "gold", name: "完全勝利", desc: "LIFE を1も減らさずにラウンドを取る（CHARGE で減らした分も含む）" },
        { id: "perfectGame", rank: "platinum", name: "パーフェクトゲーム", desc: "ゲーム全体で LIFE を1も減らさずに勝つ（CHARGE で減らした分も含む）" },
        { id: "cliff", rank: "silver", name: "崖っぷち", desc: "LIFE 1 まで追い込まれてからラウンドを取る" },
        { id: "kishiArmed", rank: "bronze", name: "最後の賭け", desc: "初めて起死回生を発動して勝負する" },
        { id: "kishiSuccess", rank: "silver", name: "大逆転", desc: "初めて起死回生を成功させる" },
        { id: "firstCharge", rank: "bronze", name: "命を燃やせ", desc: "初めて CHARGE を使う" },
        { id: "bigHit", rank: "silver", name: "会心の一撃", desc: "1ターンで5ダメージ以上を与える" },
        { id: "oneShot", rank: "gold", name: "一撃必殺", desc: "1ターンでラウンドを決める（相手の LIFE 5→0）" },
        { id: "guard5", rank: "bronze", name: "鉄壁", desc: "じゃんけんに負けても貫通0に抑える（通算5回）" },
        { id: "sumWin", rank: "bronze", name: "読み勝ち", desc: "あいこを BP＋DP の合計で制する" },
        { id: "zeroCost", rank: "silver", name: "ゼロコスト", desc: "BP 0・DP 0 でじゃんけんに勝つ" },
        { id: "firstLoss", rank: "bronze", name: "敗北から学ぶ", desc: "初めてゲームに負ける" },
        { id: "tutorial", rank: "bronze", name: "チュートリアル完了", desc: "起死回生 DEMO を体験する" },
        { id: "master", rank: "platinum", name: "JANKEN MASTER", desc: "ほかのトロフィーをすべて獲得する" }
    ];
    const TROPHY_SVG = '<svg class="trophy-ic" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 21h8"/><path d="M12 17v4"/><path d="M7 4h10v5a5 5 0 0 1-10 0Z"/><path d="M17 5h3v2a3 3 0 0 1-3 3"/><path d="M7 5H4v2a3 3 0 0 0 3 3"/></svg>';

    function defaultStore() {
        return { v: 1, unlocked: {}, stats: { wins: 0, losses: 0, streak: 0, bestStreak: 0, guards: 0, typeWins: {} } };
    }

    // ブラウザに保存した獲得状況を読み込む（保存できない環境では、ページを開いている間だけ記録）
    function loadStore() {
        try {
            const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
            if (saved && saved.v === 1) {
                const s = defaultStore();
                s.unlocked = saved.unlocked || {};
                s.stats = Object.assign(s.stats, saved.stats || {});
                return s;
            }
        } catch (e) { /* 読み込めなければ新しく始める */ }
        return defaultStore();
    }

    function saveStore() {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(store));
        } catch (e) { /* 保存できない環境では何もしない */ }
    }

    let store = loadStore();
    let newlyUnlocked = {}; // 今回獲得したもの（スタート画面で NEW を付ける）

    function unlock(id) {
        if (!id || store.unlocked[id]) return;
        store.unlocked[id] = new Date().toISOString();
        newlyUnlocked[id] = true;
        saveStore();
        showTrophyToast(id);
        // ほかをすべて獲得したら JANKEN MASTER
        const all = TROPHIES.every(function (t) { return t.id === "master" || store.unlocked[t.id]; });
        if (all) unlock("master");
    }

    // ターンの結果で判定するトロフィー
    function onTurnResolved(t) {
        const player = state.player;
        const won = t.winner === player;
        state.track.roundLifeLost += player.lost;
        state.track.gameLifeLost += player.lost;
        if (player.life === 1) state.track.wasAtOne = true;
        if (state.demo) return; // デモはトロフィーに数えない
        if (t.playerKishi) unlock("kishiArmed");
        if (won && t.kishiSuccess) unlock("kishiSuccess");
        if (won && t.damage >= 5) unlock("bigHit");
        if (won && t.cpuLifeBefore === MAX_LIFE && state.cpu.life === 0) unlock("oneShot");
        if (won && t.winType === "sum") unlock("sumWin");
        if (won && t.winType === "hand" && player.useBp === 0 && player.useDp === 0) unlock("zeroCost");
        if (t.winner === state.cpu && t.winType === "hand" && !t.kishiSuccess && t.pierce === 0) {
            store.stats.guards++;
            saveStore();
            if (store.stats.guards >= 5) unlock("guard5");
        }
    }

    function onRoundEnd(won) {
        const track = state.track;
        if (!won && state.round === 1) track.lostRound1 = true;
        if (state.demo) return;
        if (won && track.roundLifeLost === 0) unlock("perfectRound");
        if (won && track.wasAtOne) unlock("cliff");
    }

    function onGameEnd(won) {
        const s = store.stats;
        if (won) {
            s.wins++;
            s.streak++;
            s.bestStreak = Math.max(s.bestStreak, s.streak);
            s.typeWins[state.personality] = (s.typeWins[state.personality] || 0) + 1;
        } else {
            s.losses++;
            s.streak = 0;
        }
        saveStore();
        if (!won) {
            unlock("firstLoss");
            return;
        }
        unlock("firstWin");
        unlock(TYPE_TROPHY[state.personality]);
        if (Object.keys(PERSONALITIES).every(function (k) { return s.typeWins[k] > 0; })) unlock("allTypes");
        if (s.streak >= 3) unlock("streak3");
        if (s.streak >= 5) unlock("streak5");
        if (s.wins >= 10) unlock("wins10");
        if (state.cpu.roundWins === 0) unlock("straight");
        if (state.track.lostRound1) unlock("comeback");
        if (state.track.gameLifeLost === 0) unlock("perfectGame");
    }

    // 獲得の通知（画面右上に数秒表示）
    function showTrophyToast(id) {
        const t = TROPHIES.find(function (x) { return x.id === id; });
        const $toast = $('<div class="trophy-toast" role="status">').addClass("rank-" + t.rank);
        $toast.append(TROPHY_SVG);
        const $body = $('<div class="tt-body">').appendTo($toast);
        $('<span class="lbl tt-head">').text("TROPHY UNLOCKED · " + RANK_LABEL[t.rank]).appendTo($body);
        $("<strong>").text(t.name).appendTo($body);
        $("<small>").text(t.desc).appendTo($body);
        $toast.appendTo("#toast-area");
        // 読み終えられるよう長めに表示（約6秒）
        setTimeout(function () { $toast.addClass("out"); }, 6000);
        setTimeout(function () { $toast.remove(); }, 6400);
    }

    function formatDate(iso) {
        const d = new Date(iso);
        return d.getFullYear() + "/" + (d.getMonth() + 1) + "/" + d.getDate();
    }

    // スタート画面のトロフィー一覧
    function renderTrophies() {
        const got = TROPHIES.filter(function (t) { return store.unlocked[t.id]; }).length;
        $("#trophy-count").text(got + " / " + TROPHIES.length);
        $("#trophy-bar-fill").css("width", (got / TROPHIES.length * 100) + "%");
        const s = store.stats;
        $("#trophy-stats").text("通算 " + s.wins + "勝 " + s.losses + "敗・現在 " + s.streak + "連勝・最高 " + s.bestStreak + "連勝");
        const $list = $("#trophy-list").empty();
        // ランク順に並べる（同じランクの中は定義した順のまま）
        const sorted = TROPHIES.slice().sort(function (a, b) { return RANK_ORDER[a.rank] - RANK_ORDER[b.rank]; });
        sorted.forEach(function (t) {
            const at = store.unlocked[t.id];
            const $li = $("<li>").addClass("trophy rank-" + t.rank + (at ? " unlocked" : " locked"));
            $li.append(TROPHY_SVG);
            const $body = $('<div class="tr-body">').appendTo($li);
            $('<span class="lbl tr-rank">').text(RANK_LABEL[t.rank]).appendTo($body);
            $("<strong>").text(t.name).appendTo($body);
            $("<small>").text(t.desc).appendTo($body);
            $('<span class="tr-date">').text(at ? formatDate(at) + " 獲得" : "未獲得").appendTo($body);
            if (newlyUnlocked[t.id]) $('<span class="tr-new num">NEW</span>').appendTo($li);
            $li.appendTo($list);
        });
        updateTrophyToggle();
    }

    // トロフィー一覧は最初は折りたたみ、ボタンで開閉する（PC・スマホ共通）
    function updateTrophyToggle() {
        const open = $(".trophy-section").hasClass("open");
        const newCount = Object.keys(newlyUnlocked).length;
        const $btn = $("#trophy-toggle").attr("aria-expanded", open ? "true" : "false").empty();
        $("<span>").text(open ? "▲ 一覧を閉じる" : "▼ 一覧を見る").appendTo($btn);
        if (newCount > 0 && !open) $('<span class="tr-new-count num">').text("NEW " + newCount).appendTo($btn);
    }

    function toggleTrophyList() {
        $(".trophy-section").toggleClass("open");
        updateTrophyToggle();
    }

    function resetTrophies() {
        if (!window.confirm("獲得したトロフィーと戦績をすべて消去します。よろしいですか？")) return;
        store = defaultStore();
        newlyUnlocked = {};
        try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* 何もしない */ }
        renderTrophies();
    }

    function createFighter(name) {
        return {
            name: name,
            life: MAX_LIFE,
            bp: MAX_POINT,
            dp: MAX_POINT,
            roundWins: 0,
            turnWins: 0,
            hand: null,
            useBp: 0,
            useDp: 0,
            lost: 0,          // 直前のターンで失ったLIFE（ハートが砕ける演出用）
            gained: 0,        // 起死回生で増えたLIFE
            kishiOn: false,   // 今回のターンで起死回生を発動しているか
            kishiUsed: false, // このラウンドで起死回生を使ったか
            charged: false    // このターンで CHARGE を使ったか
        };
    }

    function initGame(personalityKey) {
        state = {
            personality: personalityKey,
            round: 1,
            turn: 1,
            resolvedTurn: 0,
            phase: "select", // select / roundEnd / gameEnd / demoEnd
            demo: false,     // 起死回生デモ中か
            sel: { bp: 0, dp: 0 },
            // トロフィー判定用の記録
            track: { lostRound1: false, roundLifeLost: 0, gameLifeLost: 0, wasAtOne: false },
            player: createFighter("YOU"),
            cpu: createFighter("CPU")
        };
        $("#log-list").empty();
        initRound();
    }

    // ラウンド開始：LIFE・BP・DP・起死回生をリセット（勝利数は持ち越す）
    function initRound() {
        [state.player, state.cpu].forEach(function (f) {
            f.life = MAX_LIFE;
            f.bp = MAX_POINT;
            f.dp = MAX_POINT;
            f.hand = null;
            f.useBp = 0;
            f.useDp = 0;
            f.lost = 0;
            f.gained = 0;
            f.kishiOn = false;
            f.kishiUsed = false;
            f.charged = false;
        });
        state.turn = 1;
        state.phase = "select";
        state.track.roundLifeLost = 0;
        state.track.wasAtOne = false;
        state.sel = { bp: 0, dp: 0 };
        centerMode = "select";
        clearEffects();
        setHand("cpu", null);
        setHand("player", null);
        $("#c-select-main").text("ROUND " + state.round + " START — BP / DP を決めて勝負");
        addLog("ROUND " + state.round, "START", "round");
        render();
    }

    // ---------- ルール判定 ----------

    // 起死回生が使える条件
    function canUseKishi(self, opp) {
        return self.life === 1 && self.bp === 0 && self.dp === 0 &&
            opp.life >= 2 && !self.kishiUsed;
    }

    // 手の勝敗（a から見て）
    function judgeHand(a, b) {
        if (a === b) return "draw";
        return WINS_AGAINST[a] === b ? "win" : "lose";
    }

    function randInt(min, max) {
        return Math.floor(Math.random() * (max - min + 1)) + min;
    }

    // 性格に応じて 0〜残量 の範囲でポイントを決める
    function pickPoint(remaining, range) {
        if (remaining <= 0) return 0;
        const ratio = range[0] + Math.random() * (range[1] - range[0]);
        return Math.max(0, Math.min(remaining, Math.round(remaining * ratio)));
    }

    function decideCpuAction() {
        const cpu = state.cpu;
        const p = PERSONALITIES[state.personality];
        if (state.demo) {
            // デモでは必ずユーザーが勝つ：ユーザーの手に負ける手を出す
            cpu.hand = WINS_AGAINST[state.player.hand];
        } else {
            cpu.hand = HANDS[randInt(0, HANDS.length - 1)];
        }
        // ポイントが残り少なく、LIFE に余裕があれば 50% の確率で CHARGE する
        // （CHARGE の効果は勝負の瞬間に反映する。事前に見えてしまわないように）
        cpu.charging = !state.demo && canCharge(cpu) && cpu.life >= 3 &&
            cpu.bp + cpu.dp <= 4 && Math.random() < 0.5;
        const bpAvail = cpu.charging ? Math.min(MAX_POINT, cpu.bp + CHARGE_AMOUNT) : cpu.bp;
        const dpAvail = cpu.charging ? Math.min(MAX_POINT, cpu.dp + CHARGE_AMOUNT) : cpu.dp;
        // タイプごとの1ターンの上限を超えないようにする
        cpu.useBp = pickPoint(Math.min(bpAvail, p.maxBp), p.bp);
        cpu.useDp = pickPoint(Math.min(dpAvail, p.maxDp), p.dp);
        // 1ターンの上限（合計5）を超えたら、配分の比率を保ったまま減らす
        const sum = cpu.useBp + cpu.useDp;
        if (sum > TURN_CAP) {
            cpu.useBp = Math.round(cpu.useBp * TURN_CAP / sum);
            cpu.useDp = Math.min(cpu.useDp, TURN_CAP - cpu.useBp);
        }
        // 条件を満たしていれば 50% の確率で起死回生を使う
        cpu.kishiOn = canUseKishi(cpu, state.player) && Math.random() < 0.5;
    }

    // CHARGE（LIFE を 1 消費して BP / DP を回復）が使えるか
    function canCharge(f) {
        return !f.charged && f.life >= 2 && (f.bp < MAX_POINT || f.dp < MAX_POINT);
    }

    function applyCharge(f) {
        f.life -= 1;
        f.bp = Math.min(MAX_POINT, f.bp + CHARGE_AMOUNT);
        f.dp = Math.min(MAX_POINT, f.dp + CHARGE_AMOUNT);
        f.charged = true;
        f.lost += 1;
    }

    // このターンで選べる上限（残量と、1ターンの合計上限の小さい方）
    function selMax(key) {
        const other = key === "bp" ? "dp" : "bp";
        return Math.max(0, Math.min(state.player[key], TURN_CAP - state.sel[other]));
    }

    // ---------- ターン進行 ----------

    function play(hand) {
        if (busy || state === null || state.phase !== "select") return;
        const player = state.player;
        const cpu = state.cpu;

        player.hand = hand;
        player.useBp = Math.min(state.sel.bp, player.bp);
        player.useDp = Math.min(state.sel.dp, player.dp, TURN_CAP - player.useBp);
        if (!canUseKishi(player, cpu)) player.kishiOn = false;
        player.lost = cpu.lost = 0;
        player.gained = cpu.gained = 0;

        decideCpuAction();

        busy = true;
        centerMode = "select";
        $(".hand-btn").removeClass("picked");
        $('.hand-btn[data-hand="' + hand + '"]').addClass("picked");
        setHand("cpu", null);
        setHand("player", null);
        $("#c-select-main").text(player.kishiOn ? "起死回生、勝負！" : "勝負！");
        render();
        startSpin();

        // 「じゃん・けん・ぽん！」のカウント演出
        const words = ["じゃん", "けん", "ぽん！"];
        // 操作パネルに文字が重ならないよう、パネルより上の範囲にだけ表示する
        const ctrlTop = document.getElementById("controls").getBoundingClientRect().top;
        $("#countdown").css("bottom", Math.max(0, window.innerHeight - ctrlTop) + "px").removeClass("hidden");
        words.forEach(function (w, i) {
            setTimeout(function () {
                const $t = $("#countdown-text").text(w).toggleClass("go", i === words.length - 1);
                restartAnimation($t, "cd-pop");
                if (i === words.length - 1) flash("white");
            }, i * 420);
        });
        setTimeout(function () {
            $("#countdown").addClass("hidden");
            resolveTurn();
        }, words.length * 420 + 120);
    }

    function resolveTurn() {
        const player = state.player;
        const cpu = state.cpu;
        stopSpin();

        // CPU の CHARGE はここで反映する
        const cpuCharged = cpu.charging;
        if (cpuCharged) {
            applyCharge(cpu);
            addLog("R" + state.round + "-T" + state.turn, "CPU CHARGE：LIFE −1 → BP/DP +" + CHARGE_AMOUNT, "charge");
        }

        // 手を公開
        setHand("player", player.hand);
        setHand("cpu", cpu.hand);
        restartAnimation($("#player-hand, #cpu-hand"), "glitch-in");

        const handResult = judgeHand(player.hand, cpu.hand);
        const cpuLifeBefore = cpu.life;          // トロフィー「一撃必殺」の判定用
        const playerKishi = player.kishiOn;      // トロフィー「最後の賭け」の判定用
        let winner = null;
        let loser = null;
        let winType = null; // "hand"：じゃんけんの勝ち / "sum"：あいこで合計値の勝ち
        let damage = 0;
        let pierce = 0;
        let kishiSuccess = false;
        const res = { verdict: "", cls: "", formula: [], dmg: "", dmgCls: "", unit: "DMG", target: "" };
        const sumP = player.useBp + player.useDp;
        const sumC = cpu.useBp + cpu.useDp;
        const sumLine = "<span><i>あいこ</i>YOU <b>" + sumP + "</b> (<b class='c-bp'>" + player.useBp + "</b>+<b class='c-dp'>" +
            player.useDp + "</b>) vs CPU <b>" + sumC + "</b> (<b class='c-bp'>" + cpu.useBp + "</b>+<b class='c-dp'>" + cpu.useDp + "</b>)</span>";

        if (handResult === "win") {
            winner = player; loser = cpu; winType = "hand";
        } else if (handResult === "lose") {
            winner = cpu; loser = player; winType = "hand";
        } else if (sumP > sumC) {
            winner = player; loser = cpu; winType = "sum";
        } else if (sumC > sumP) {
            winner = cpu; loser = player; winType = "sum";
        }

        if (winner === null) {
            // あいこ＆合計も同じ → 引き分け
            res.verdict = "DRAW"; res.cls = "draw";
            res.formula = [
                sumLine,
                "<small class='f-note'>あいこは BP＋DP の合計で勝負。合計も同じなので引き分け</small>"
            ];
            res.dmg = "0"; res.dmgCls = "zero"; res.unit = "DRAW"; res.target = "ダメージなし";
        } else if (winType === "hand" && winner.kishiOn) {
            // 起死回生：ダメージはなく、LIFEを入れ替えるだけ
            kishiSuccess = true;
            const wBefore = winner.life;
            const lBefore = loser.life;
            winner.life = lBefore;
            loser.life = wBefore;
            winner.gained = winner.life - wBefore;
            loser.lost += lBefore - loser.life;
            res.verdict = winner === player ? "起死回生!!" : "CPU 起死回生!!";
            res.cls = "kishi";
            res.formula = [
                "<span><i>起死回生 成功</i>LIFE を入れ替え</span>",
                "<span>YOU <b>" + (winner === player ? wBefore : lBefore) + "</b> → <b class='c-life'>" + player.life +
                "</b>　CPU <b>" + (winner === cpu ? wBefore : lBefore) + "</b> → <b class='c-life'>" + cpu.life + "</b></span>"
            ];
            res.dmg = "⇄"; res.dmgCls = "swap"; res.unit = "SWAP"; res.target = "LIFE 逆転";
        } else {
            if (winType === "hand") {
                pierce = Math.max(0, winner.useBp - loser.useDp);
                damage = 1 + pierce;
                res.formula = [
                    "<span><i>ダメージ</i>基本 <b>1</b> ＋ 貫通 <b>" + pierce + "</b>" +
                    (winner.useBp <= loser.useDp ? "（防御成功）" : "") + "</span>",
                    "<small class='f-note'>貫通 ＝ 勝った側の攻撃 <b class='c-bp'>BP " + winner.useBp +
                    "</b> − 負けた側の防御 <b class='c-dp'>DP " + loser.useDp + "</b>（マイナスは0）</small>"
                ];
            } else {
                damage = 1;
                res.formula = [
                    sumLine,
                    "<small class='f-note'>あいこは BP＋DP の合計が大きい方の勝ち → 1ダメージ</small>"
                ];
            }
            // ターンの結果は「HIT! / DAMAGED」。ラウンドの勝敗（YOU WIN / LOSE）と区別する
            res.verdict = winner === player ? "HIT!" : "DAMAGED";
            res.cls = winner === player ? "win" : "lose";
            res.dmg = String(damage);
            // 与えたダメージは水色、受けたダメージは赤
            res.dmgCls = winner === player ? "dealt" : "";
            res.target = "→ " + loser.name;
            const before = loser.life;
            loser.life = Math.max(0, loser.life - damage);
            loser.lost += before - loser.life;  // CHARGE で減った分に加算
        }

        // 起死回生が不発だった場合
        [player, cpu].forEach(function (f) {
            if (f.kishiOn && !kishiSuccess) {
                res.formula.push("<span class='c-kishi'>※ " + f.name + " の起死回生は不発…</span>");
            }
        });
        if (cpuCharged) {
            res.formula.push("<span class='c-life'>※ CPU が CHARGE（LIFE −1 → BP/DP +" + CHARGE_AMOUNT + "）</span>");
        }

        if (winner !== null) winner.turnWins++;
        res.hands = "YOU " + player.hand + "  vs  CPU " + cpu.hand;

        // ターンログ
        const logType = kishiSuccess ? "kishi" : (winner === null ? "draw" : (winner === player ? "win" : "lose"));
        let logResult;
        if (kishiSuccess) logResult = winner.name + " 起死回生 → LIFE 入れ替え";
        else if (winner === null) logResult = "引き分け";
        else logResult = loser.name + " に " + damage + " DMG";
        addLog(
            "R" + state.round + "-T" + state.turn,
            "YOU " + player.hand + "(BP" + player.useBp + "/DP" + player.useDp + (player.kishiOn ? "/起死回生" : "") + ")" +
            " vs CPU " + cpu.hand + "(BP" + cpu.useBp + "/DP" + cpu.useDp + (cpu.kishiOn ? "/起死回生" : "") + ") → " + logResult,
            logType
        );

        // トロフィーの判定（ポイントを消費する前の、このターンの配分で判定する）
        onTurnResolved({
            winner: winner, winType: winType, damage: damage, pierce: pierce,
            kishiSuccess: kishiSuccess, playerKishi: playerKishi, cpuLifeBefore: cpuLifeBefore
        });

        // 使ったポイントの消費・起死回生の使用済み処理
        [player, cpu].forEach(function (f) {
            f.bp -= f.useBp;
            f.dp -= f.useDp;
            if (f.kishiOn) {
                f.kishiUsed = true;
                f.kishiOn = false;
            }
            // CHARGE は1ターンに1回。ターンが終わったら再び使える
            f.charged = false;
            f.charging = false;
        });

        // 中央パネルに結果を表示
        showResult(res);
        state.resolvedTurn = state.turn;
        state.turn++;
        // 次のターンの配分は 0 に戻す（前のターンの配分をうっかり使い回さないように）
        state.sel.bp = 0;
        state.sel.dp = 0;
        render();

        // 演出
        restartAnimation($("#clash-cpu-bp, #clash-cpu-dp"), "lock-in");
        if (kishiSuccess) {
            flash("kishi");
            restartAnimation($("#" + idOf(winner)), "glow-win");
            restartAnimation($("#player-life, #cpu-life"), "swap-anim");
        } else if (damage > 0) {
            restartAnimation($("#" + idOf(loser)), "shake");
            $("#" + idOf(loser) + "-pop").text("-" + damage);
            restartAnimation($("#" + idOf(loser) + "-pop"), "show");
            restartAnimation($("#res-dmg"), "slam");
            if (pierce >= 2) {
                restartAnimation($("#battle-screen"), "screen-shake");
                flash("white");
            }
        }

        setTimeout(function () {
            busy = false;
            // ハートの砕ける演出は1回だけ
            player.lost = cpu.lost = 0;
            player.gained = cpu.gained = 0;
            if (state.demo) {
                // デモは1回勝負で終了（ラウンド判定はしない）
                state.phase = "demoEnd";
                unlock("tutorial");
            } else {
                checkRoundEnd();
            }
            render();
        }, 1000);
    }

    function checkRoundEnd() {
        const player = state.player;
        const cpu = state.cpu;
        if (player.life > 0 && cpu.life > 0) return;

        const roundWinner = player.life > 0 ? player : cpu;
        roundWinner.roundWins++;
        addLog("ROUND " + state.round, roundWinner.name + " の勝ち", "round");
        const win = roundWinner === player;
        onRoundEnd(win);

        if (roundWinner.roundWins >= ROUNDS_TO_WIN) {
            state.phase = "gameEnd";
            onGameEnd(win);
            showOverlay({
                sub: "FINAL RESULT",
                title: win ? "VICTORY" : "DEFEAT",
                text: "ターン勝利数　YOU " + player.turnWins + " - " + cpu.turnWins + " CPU",
                button: "PLAY AGAIN",
                win: win,
                newDot: roundWinner
            });
        } else {
            state.phase = "roundEnd";
            showOverlay({
                sub: "ROUND " + state.round + " RESULT",
                title: win ? "YOU WIN" : "YOU LOSE",
                text: (player.roundWins === cpu.roundWins ? "決着は ROUND " + (state.round + 1) + " へ" :
                    (win ? "あと1ラウンドで勝利！" : "次のラウンドを落とすと負け…")),
                button: "NEXT ROUND",
                win: win,
                newDot: roundWinner
            });
        }
    }

    // ---------- 画面表示 ----------

    function idOf(f) {
        return f === state.player ? "player" : "cpu";
    }

    function setHand(id, hand) {
        $("#" + id + "-hand").html(hand ? HAND_SVG[hand] : '<span class="q">?</span>');
    }

    function renderDots($el, wins, newIndex) {
        let html = "";
        for (let i = 0; i < ROUNDS_TO_WIN; i++) {
            html += '<i class="' + (i < wins ? "on" : "") + (i === newIndex ? " new" : "") + '"></i>';
        }
        $el.html(html);
    }

    function renderHearts(f) {
        let html = "";
        for (let i = 0; i < MAX_LIFE; i++) {
            let cls = "";
            if (i < f.life) cls = (f.gained > 0 && i >= f.life - f.gained) ? "on gain" : "on";
            else if (i < f.life + f.lost) cls = "breaking";
            html += HEART_SVG.replace("%CLS%", cls);
        }
        $("#" + idOf(f) + "-hearts").html(html);
    }

    function renderCells($el, remaining, pending) {
        let html = "";
        for (let i = 0; i < MAX_POINT; i++) {
            let cls = "";
            if (i < remaining - pending) cls = "on";
            else if (i < remaining) cls = "on pending";
            html += '<i class="' + cls + '"></i>';
        }
        $el.html(html);
    }

    function render() {
        if (state === null) return;
        const player = state.player;
        const cpu = state.cpu;
        const selecting = !busy && state.phase === "select";

        // スコアボード
        $("#round-no").text(state.round);
        $("#turn-no").text(state.turn);
        renderDots($("#cpu-dots"), cpu.roundWins, -1);
        renderDots($("#player-dots"), player.roundWins, -1);

        // 左右のカード
        [player, cpu].forEach(function (f) {
            const id = idOf(f);
            const isPlayer = f === player;
            renderHearts(f);
            $("#" + id + "-life").text(f.life);
            $("#" + id + "-bp").text(f.bp);
            $("#" + id + "-dp").text(f.dp);
            renderCells($("#" + id + "-bp-cells"), f.bp, isPlayer && selecting ? state.sel.bp : 0);
            renderCells($("#" + id + "-dp-cells"), f.dp, isPlayer && selecting ? state.sel.dp : 0);
            $("#" + id + "-turn-wins").text(f.turnWins);
            $("#" + id + "-kishi-badge").toggleClass("hidden", !f.kishiUsed);
            $("#" + id).toggleClass("pinch", f.life === 1);
        });

        // 中央パネル
        const kishiOk = canUseKishi(player, cpu);
        if (!kishiOk) player.kishiOn = false;

        if (centerMode === "result") {
            $("#phase-label").text("TURN " + state.resolvedTurn + " · RESULT");
            $("#clash-you-bp").text(player.useBp);
            $("#clash-you-dp").text(player.useDp);
            $("#clash-cpu-bp").text(cpu.useBp).attr("class", "num cnum c-bp glow-bp");
            $("#clash-cpu-dp").text(cpu.useDp).attr("class", "num cnum c-dp glow-dp");
        } else {
            $("#phase-label").text("TURN " + state.turn + " · STANDBY");
            $("#clash-you-bp").text(state.sel.bp);
            $("#clash-you-dp").text(state.sel.dp);
            if (spinTimer === null) {
                $("#clash-cpu-bp, #clash-cpu-dp").text("??").attr("class", "num cnum hidden-val");
            }
            const armed = player.kishiOn;
            const charged = centerMode === "charge";
            $("#phase-tag").text(armed ? "KISHI KAISEI" : (charged ? "CHARGE" : "SELECT"))
                .attr("class", "lbl " + (armed ? "c-kishi" : (charged ? "c-life" : "")));
        }
        // 中央パネル：結果 / CHARGE 直後 / 起死回生 発動中 / 配分中 のどれか1つを表示
        const showKishi = centerMode !== "result" && player.kishiOn;
        $("#c-result").toggleClass("hidden", centerMode !== "result");
        $("#c-charge").toggleClass("hidden", centerMode !== "charge" || showKishi);
        $("#c-kishi").toggleClass("hidden", !showKishi);
        $("#c-select").toggleClass("hidden", centerMode !== "select" || showKishi);
        $("#kishi-you-life").text(player.life);
        $("#kishi-cpu-life").text(cpu.life);

        // ポイント選択（残量0なら0で固定。1ターンの合計は TURN_CAP まで）
        state.sel.bp = Math.min(state.sel.bp, player.bp);
        state.sel.dp = Math.min(state.sel.dp, player.dp, TURN_CAP - state.sel.bp);
        ["bp", "dp"].forEach(function (key) {
            const max = selMax(key);
            $("#sel-" + key).text(state.sel[key]);
            $("#sel-" + key + "-max").text(max);
            // 合計の上限で MAX が残量より小さくなっているときは、その理由を添える
            $("#sel-" + key + "-cap").toggleClass("hidden", max >= player[key]);
            const $st = $('.stepper[data-target="' + key + '"]');
            $st.toggleClass("fixed", player[key] === 0);
            $st.find('.stp[data-delta="-1"]').prop("disabled", !selecting || state.sel[key] <= 0);
            $st.find('.stp[data-delta="1"]').prop("disabled", !selecting || state.sel[key] >= max);
        });
        const selSum = state.sel.bp + state.sel.dp;
        $("#c-select-sum, #c-charge-sum").text("このターン　BP " + state.sel.bp + " ＋ DP " + state.sel.dp +
            " ＝ 合計 " + selSum + " / " + TURN_CAP);

        // CHARGE ボタン
        const chargeOk = selecting && canCharge(player);
        $("#charge-btn").prop("disabled", !chargeOk).toggleClass("ready", chargeOk);

        // デモ終了後は、手のボタンの代わりに「スタート画面に戻る」を表示
        const demoEnd = state.phase === "demoEnd";
        $("#hands").toggleClass("hidden", demoEnd);
        $("#demo-exit").toggleClass("hidden", !demoEnd);

        // 手のボタン
        $(".hand-btn").prop("disabled", !selecting);
        if (selecting) $(".hand-btn").removeClass("picked");

        // 起死回生ボタン
        const $k = $("#kishi-btn").removeClass("ready armed");
        $k.prop("disabled", !kishiOk || !selecting);
        $k.attr("aria-pressed", player.kishiOn ? "true" : "false");
        if (player.kishiUsed) {
            $("#kishi-sub").html("このラウンドは<br>使用済み");
        } else if (player.kishiOn) {
            $k.addClass("armed");
            $("#kishi-sub").html("ARMED<br>勝てば LIFE 逆転");
        } else if (kishiOk) {
            $k.addClass("ready");
            $("#kishi-sub").html("使用可能！<br>押して発動");
        } else {
            $("#kishi-sub").html("LIFE 1・BP 0・DP 0<br>相手 LIFE 2以上で解放");
        }
    }

    function showResult(res) {
        centerMode = "result";
        $("#res-verdict").text(res.verdict).attr("class", "num " + res.cls);
        $("#res-hands").text(res.hands);
        $("#res-formula").html(res.formula.join(""));
        $("#res-dmg").text(res.dmg).attr("class", "num dmg-num " + res.dmgCls);
        $("#res-unit").text(res.unit).attr("class", "num dmg-unit " + res.dmgCls);
        $("#res-target").text(res.target);
        $("#phase-tag").text(res.verdict).attr("class", "lbl " +
            ({ win: "c-you", lose: "c-life", kishi: "c-kishi", draw: "" })[res.cls]);
    }

    // CPUの BP/DP をスロットのように回す
    function startSpin() {
        stopSpin();
        $("#clash-cpu-bp, #clash-cpu-dp").attr("class", "num cnum spinning");
        spinTimer = setInterval(function () {
            $("#clash-cpu-bp").text(randInt(0, 9));
            $("#clash-cpu-dp").text(randInt(0, 9));
        }, 60);
    }

    function stopSpin() {
        if (spinTimer !== null) {
            clearInterval(spinTimer);
            spinTimer = null;
        }
    }

    function addLog(tag, text, type) {
        const $li = $("<li>").addClass(type);
        $("<span>").addClass("tag").text(tag).appendTo($li);
        $("<span>").text(text).appendTo($li);
        $li.prependTo("#log-list");
        // 新しい行は一番上に入るので、スクロールして読んでいても最新の行が見えるように戻す
        $("#log-list").scrollTop(0);
    }

    function showOverlay(o) {
        $("#ov-sub").text(o.sub);
        $("#ov-title").text(o.title);
        $("#ov-text").text(o.text);
        $("#ov-btn-label").text(o.button);
        $("#ov-count").text(state.cpu.roundWins + " - " + state.player.roundWins);
        renderDots($("#ov-cpu-dots"), state.cpu.roundWins, o.newDot === state.cpu ? state.cpu.roundWins - 1 : -1);
        renderDots($("#ov-player-dots"), state.player.roundWins, o.newDot === state.player ? state.player.roundWins - 1 : -1);
        $("#overlay").removeClass("hidden win lose").addClass(o.win ? "win" : "lose");
        if (o.win) flash("white");
    }

    // 前のターン・前のゲームの演出クラスを外す
    // （非表示→再表示のときにアニメーションが再生されてしまうのを防ぐ）
    function clearEffects() {
        $(".pop").removeClass("show").text("");
        $(".fighter").removeClass("shake glow-win");
        $("#battle-screen").removeClass("screen-shake");
        $("#res-dmg").removeClass("slam");
        $("#player-life, #cpu-life").removeClass("swap-anim");
        $("#player-hand, #cpu-hand").removeClass("glitch-in");
        $("#clash-cpu-bp, #clash-cpu-dp").removeClass("lock-in");
        $(".hand-btn").removeClass("picked");
        $("#flash").removeClass("white kishi");
    }

    function flash(type) {
        restartAnimation($("#flash").removeClass("white kishi"), type);
    }

    // CSSアニメーションを最初から再生し直す
    function restartAnimation($el, className) {
        $el.removeClass(className);
        $el.each(function () { void this.getBoundingClientRect(); });
        $el.addClass(className);
    }

    // ---------- 操作 ----------

    function stepSelector(key, delta) {
        if (busy || state === null || state.phase !== "select") return;
        const max = selMax(key);
        const next = Math.max(0, Math.min(max, state.sel[key] + delta));
        if (next === state.sel[key]) return;
        state.sel[key] = next;
        render();
        restartAnimation($("#sel-" + key), "bump");
    }

    // CHARGE：LIFE を 1 消費して BP / DP を 3 ずつ回復（1ターンに1回）
    // CHARGE ボタン：まず確認画面を出す
    let chargeReturnFocus = null;
    function openChargeConfirm() {
        if (busy || state === null || state.phase !== "select") return;
        const p = state.player;
        if (!canCharge(p)) return;
        $("#cm-life").text(p.life + " → " + (p.life - 1));
        $("#cm-bp").text(p.bp + " → " + Math.min(MAX_POINT, p.bp + CHARGE_AMOUNT));
        $("#cm-dp").text(p.dp + " → " + Math.min(MAX_POINT, p.dp + CHARGE_AMOUNT));
        chargeReturnFocus = document.activeElement;
        $("#charge-modal").removeClass("hidden");
        $("#charge-ok").trigger("focus");
    }

    function closeChargeConfirm() {
        $("#charge-modal").addClass("hidden");
        if (chargeReturnFocus) $(chargeReturnFocus).trigger("focus");
        chargeReturnFocus = null;
    }

    function confirmCharge() {
        closeChargeConfirm();
        chargePlayer();
    }

    function chargePlayer() {
        if (busy || state === null || state.phase !== "select") return;
        const player = state.player;
        if (!canCharge(player)) return;
        const before = { life: player.life, bp: player.bp, dp: player.dp };
        applyCharge(player);
        // 中央パネルを「CHARGE!」表示に切り替える（前のターンの結果は消す）
        $("#cc-life").text(before.life + " → " + player.life);
        $("#cc-bp").text(before.bp + " → " + player.bp);
        $("#cc-dp").text(before.dp + " → " + player.dp);
        centerMode = "charge";
        addLog("R" + state.round + "-T" + state.turn, "YOU CHARGE：LIFE −1 → BP/DP +" + CHARGE_AMOUNT, "charge");
        // CHARGE で減らした LIFE も「完全勝利」の判定では減らしたものとして数える
        state.track.roundLifeLost += 1;
        state.track.gameLifeLost += 1;
        if (player.life === 1) state.track.wasAtOne = true;
        if (!state.demo) unlock("firstCharge");
        render();
        restartAnimation($("#player-bp, #player-dp"), "bump");
        restartAnimation($("#charge-btn"), "charged");
        // ハートが砕ける演出は1回だけ
        setTimeout(function () {
            if (state) state.player.lost = 0;
        }, 900);
    }

    function toggleKishi() {
        if (busy || state === null || state.phase !== "select") return;
        if (!canUseKishi(state.player, state.cpu)) return;
        state.player.kishiOn = !state.player.kishiOn;
        centerMode = "select";
        if (state.player.kishiOn) flash("kishi");
        render();
    }

    function startGame(type) {
        newlyUnlocked = {}; // 「NEW」表示は、次のゲームを始めたら消す
        initGame(type);
        $("#cpu-type-label").text(PERSONALITIES[type].name);
        $("#demo-badge").addClass("hidden");
        $("#header-info").removeClass("hidden");
        $("#start-screen").addClass("hidden");
        $("#battle-screen").removeClass("hidden");
    }

    // 起死回生デモ：起死回生ボタンが押せる状態から1回だけ勝負する
    function startDemo() {
        startGame("balanced");
        const player = state.player;
        const cpu = state.cpu;
        state.demo = true;
        state.turn = 7;
        player.life = 1;   // LIFE 1
        player.bp = 0;     // BP 0
        player.dp = 0;     // DP 0
        cpu.life = 4;      // 相手 LIFE 2以上
        cpu.bp = 3;
        cpu.dp = 2;
        state.sel = { bp: 0, dp: 0 };
        $("#demo-badge").removeClass("hidden");
        $("#c-select-main").text("DEMO — 起死回生ボタンを押して勝負！");
        addLog("DEMO", "起死回生が使える状態からスタート", "kishi");
        render();
    }

    // 対戦中に見返せるルール
    let ruleReturnFocus = null;
    function openRules() {
        ruleReturnFocus = document.activeElement;
        $("#rule-modal").removeClass("hidden");
        $("#rule-close").trigger("focus");
    }

    function closeRules() {
        $("#rule-modal").addClass("hidden");
        if (ruleReturnFocus) $(ruleReturnFocus).trigger("focus");
        ruleReturnFocus = null;
    }

    function backToStart() {
        state = null;
        closeRules();
        $("#charge-modal").addClass("hidden");
        $("#overlay").addClass("hidden");
        $("#header-info").addClass("hidden");
        $("#battle-screen").addClass("hidden");
        renderTrophies();
        $("#start-screen").removeClass("hidden");
    }

    function onOverlayButton() {
        $("#overlay").addClass("hidden");
        if (state.phase === "roundEnd") {
            state.round++;
            initRound();
        } else if (state.phase === "gameEnd") {
            backToStart();
        }
    }

    // スタート画面のトロフィー一覧
    renderTrophies();
    $("#trophy-reset").on("click", resetTrophies);
    $("#trophy-toggle").on("click", toggleTrophyList);

    // スタート画面の傾向ゲージを作る
    $(".mini-cells").each(function () {
        // CPU TYPE ごとの1ターンの上限（最大5）を5マスで表示
        const n = parseInt($(this).data("n"), 10);
        let html = "";
        for (let i = 0; i < TURN_CAP; i++) html += '<i class="' + (i < n ? "on" : "") + '"></i>';
        $(this).addClass($(this).data("kind")).html(html);
    });

    // ---------- イベント ----------

    $(".ptype").on("click", function () {
        startGame($(this).data("type"));
    });

    $(".hand-btn").on("click", function () {
        play($(this).data("hand"));
    });

    $(".stp").on("click", function () {
        const key = $(this).closest(".stepper").data("target");
        stepSelector(key, parseInt($(this).data("delta"), 10));
    });

    $("#kishi-btn").on("click", toggleKishi);
    $("#charge-btn").on("click", openChargeConfirm);
    $("#charge-ok").on("click", confirmCharge);
    $("#charge-cancel").on("click", closeChargeConfirm);
    // 背景（暗い部分）をクリックしてもやめる
    $("#charge-modal").on("click", function (e) {
        if (e.target === this) closeChargeConfirm();
    });
    $("#demo-btn").on("click", startDemo);
    $("#demo-exit").on("click", backToStart);
    $("#ov-btn").on("click", onOverlayButton);
    $("#rule-btn").on("click", openRules);
    $("#rule-close").on("click", closeRules);
    // 背景（暗い部分）をクリックしても閉じる
    $("#rule-modal").on("click", function (e) {
        if (e.target === this) closeRules();
    });

    // キーボード操作
    $(document).on("keydown", function (e) {
        const key = (e.key || "").toLowerCase();

        // CHARGE の確認中は Enter で実行、Esc でやめる。ほかのキーは受け付けない
        if (!$("#charge-modal").hasClass("hidden")) {
            if (key === "enter") {
                e.preventDefault();
                confirmCharge();
            } else if (key === "escape") {
                e.preventDefault();
                closeChargeConfirm();
            }
            return;
        }

        // ルール表示中は Esc / Enter / R で閉じる。ほかのキーは受け付けない
        if (!$("#rule-modal").hasClass("hidden")) {
            if (key === "escape" || key === "enter" || key === "r") {
                e.preventDefault();
                closeRules();
            }
            return;
        }

        // オーバーレイ表示中は Enter / Space のみ
        if (!$("#overlay").hasClass("hidden")) {
            if (key === "enter" || key === " ") {
                e.preventDefault();
                onOverlayButton();
            }
            return;
        }

        // スタート画面：1〜4 で性格を選ぶ、D で起死回生デモ
        if (state === null) {
            const types = ["aggressive", "defensive", "balanced", "random"];
            const idx = ["1", "2", "3", "4"].indexOf(key);
            if (idx >= 0) startGame(types[idx]);
            if (key === "d") startDemo();
            return;
        }

        // 対戦中：R でルールを開く
        if (key === "r") {
            e.preventDefault();
            openRules();
            return;
        }

        // デモ終了後：Enter でスタート画面に戻る
        if (state.phase === "demoEnd") {
            if (key === "enter" || key === " ") {
                e.preventDefault();
                backToStart();
            }
            return;
        }

        if (e.repeat && ["1", "2", "3", "k", "c"].indexOf(key) >= 0) return;

        switch (key) {
            case "1": play("グー"); break;
            case "2": play("チョキ"); break;
            case "3": play("パー"); break;
            case "q": stepSelector("bp", -1); break;
            case "w": stepSelector("bp", 1); break;
            case "a": stepSelector("dp", -1); break;
            case "s": stepSelector("dp", 1); break;
            case "k": toggleKishi(); break;
            case "c": openChargeConfirm(); break;
            default: return;
        }
        e.preventDefault();
    });
});
