// ============================================================
//  JANKEN BATTLE
// ============================================================
$(function () {

    // ---------- 定数 ----------
    const HANDS = ["グー", "チョキ", "パー"];
    const HAND_ICON = { "グー": "✊", "チョキ": "✌️", "パー": "✋" };
    // キーの手が、値の手に勝つ
    const WINS_AGAINST = { "グー": "チョキ", "チョキ": "パー", "パー": "グー" };

    const MAX_LIFE = 5;
    const MAX_POINT = 10;
    const ROUNDS_TO_WIN = 2;

    // CPUの性格：BP/DPを「残量の何割」使うかの範囲 [最小, 最大]
    const PERSONALITIES = {
        aggressive: { name: "攻撃型", bp: [0.4, 0.9], dp: [0.0, 0.3] },
        defensive: { name: "防御型", bp: [0.0, 0.3], dp: [0.4, 0.9] },
        balanced: { name: "バランス型", bp: [0.15, 0.5], dp: [0.15, 0.5] },
        random: { name: "気まぐれ型", bp: [0.0, 1.0], dp: [0.0, 1.0] }
    };

    // ---------- 状態 ----------
    let state = null;
    let busy = false; // 演出中は操作を受け付けない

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
            kishiOn: false,   // 今回のターンで起死回生を発動しているか
            kishiUsed: false  // このラウンドで起死回生を使ったか
        };
    }

    function initGame(personalityKey) {
        state = {
            personality: personalityKey,
            round: 1,
            turn: 1,
            phase: "select", // select / roundEnd / gameEnd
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
            f.kishiOn = false;
            f.kishiUsed = false;
        });
        state.turn = 1;
        state.phase = "select";
        $("#cpu-hand, #player-hand").text("？");
        $("#cpu-used").text("BP ? / DP ?");
        $("#player-used").text("BP - / DP -");
        $("#message").text("ROUND " + state.round + " START！ BP / DP を決めて、手を選んでください");
        $("#breakdown").text("");
        setSelector("bp", 1);
        setSelector("dp", 1);
        addLog("— ROUND " + state.round + " START —", "round");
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
        cpu.hand = HANDS[randInt(0, HANDS.length - 1)];
        cpu.useBp = pickPoint(cpu.bp, p.bp);
        cpu.useDp = pickPoint(cpu.dp, p.dp);
        // 条件を満たしていれば 50% の確率で起死回生を使う
        cpu.kishiOn = canUseKishi(cpu, state.player) && Math.random() < 0.5;
    }

    // ---------- ターン進行 ----------

    function play(hand) {
        if (busy || state === null || state.phase !== "select") return;
        const player = state.player;
        const cpu = state.cpu;

        player.hand = hand;
        player.useBp = Math.min(getSelector("bp"), player.bp);
        player.useDp = Math.min(getSelector("dp"), player.dp);
        if (!canUseKishi(player, cpu)) player.kishiOn = false;

        decideCpuAction();

        // 「じゃん・けん・ぽん！」のカウント演出
        busy = true;
        render();
        $("#breakdown").text("");
        $("#cpu-hand, #player-hand").text("？").removeClass("reveal");
        $("#cpu-used").text("BP ? / DP ?");
        $("#player-used").text("BP " + player.useBp + " / DP " + player.useDp);

        const words = ["じゃん", "けん", "ぽん！"];
        words.forEach(function (w, i) {
            setTimeout(function () {
                $("#message").text(w);
                restartAnimation($("#message"), "pulse");
            }, i * 380);
        });
        setTimeout(resolveTurn, words.length * 380);
    }

    function resolveTurn() {
        const player = state.player;
        const cpu = state.cpu;

        // 手と使ったポイントを公開
        $("#player-hand").text(HAND_ICON[player.hand]);
        $("#cpu-hand").text(HAND_ICON[cpu.hand]);
        restartAnimation($("#player-hand, #cpu-hand"), "reveal");
        $("#cpu-used").text("BP " + cpu.useBp + " / DP " + cpu.useDp);
        restartAnimation($("#cpu-used"), "flash-text");

        const handResult = judgeHand(player.hand, cpu.hand);
        let winner = null;
        let loser = null;
        let winType = null; // "hand"：じゃんけんの勝ち / "sum"：あいこで合計値の勝ち
        let message = "";
        let breakdown = "";
        let damage = 0;
        let kishiSuccess = false;

        if (handResult === "win") {
            winner = player; loser = cpu; winType = "hand";
        } else if (handResult === "lose") {
            winner = cpu; loser = player; winType = "hand";
        } else {
            const sumP = player.useBp + player.useDp;
            const sumC = cpu.useBp + cpu.useDp;
            breakdown = "あいこ → 合計 YOU " + sumP + "（BP" + player.useBp + "+DP" + player.useDp + "） vs CPU " +
                sumC + "（BP" + cpu.useBp + "+DP" + cpu.useDp + "）";
            if (sumP > sumC) {
                winner = player; loser = cpu; winType = "sum";
            } else if (sumC > sumP) {
                winner = cpu; loser = player; winType = "sum";
            }
        }

        if (winner === null) {
            message = "あいこ … 合計値も同じで引き分け！";
            breakdown += " → 引き分け（ダメージなし）";
        } else if (winType === "hand" && winner.kishiOn) {
            // 起死回生：ダメージはなく、LIFEを入れ替えるだけ
            kishiSuccess = true;
            const wBefore = winner.life;
            const lBefore = loser.life;
            winner.life = lBefore;
            loser.life = wBefore;
            message = winner.name + " の起死回生！！ LIFE が逆転した！";
            breakdown = "起死回生成功：" + winner.name + " LIFE " + wBefore + " → " + winner.life +
                "　/　" + loser.name + " LIFE " + lBefore + " → " + loser.life;
        } else {
            if (winType === "hand") {
                const pierce = Math.max(0, winner.useBp - loser.useDp);
                damage = 1 + pierce;
                const pierceText = pierce > 0
                    ? "貫通 " + pierce + "（BP" + winner.useBp + " − DP" + loser.useDp + "）"
                    : "貫通 0（BP" + winner.useBp + " ≦ DP" + loser.useDp + " で防いだ）";
                breakdown = "基本 1 ＋ " + pierceText + " ＝ " + loser.name + " に " + damage + " ダメージ";
                message = (winner === player ? "勝ち！" : "負け…") + " " +
                    HAND_ICON[player.hand] + " vs " + HAND_ICON[cpu.hand];
            } else {
                damage = 1;
                breakdown += " → " + winner.name + " の勝ち、" + loser.name + " に 1 ダメージ";
                message = "あいこ … 合計値で " + (winner === player ? "勝ち！" : "負け…");
            }
            loser.life = Math.max(0, loser.life - damage);
        }

        // 起死回生が不発だった場合のメッセージ
        [player, cpu].forEach(function (f) {
            if (f.kishiOn && !kishiSuccess) {
                breakdown += "　※" + f.name + " の起死回生は不発…";
            }
        });

        if (winner !== null) winner.turnWins++;

        // ターンログ
        const resultLabel = winner === null ? "引き分け" : (winner === player ? "YOU 勝ち" : "CPU 勝ち");
        addLog(
            "R" + state.round + "-T" + state.turn + "　YOU " + HAND_ICON[player.hand] +
            "(BP" + player.useBp + "/DP" + player.useDp + (player.kishiOn ? "/起死回生" : "") + ")" +
            " vs CPU " + HAND_ICON[cpu.hand] +
            "(BP" + cpu.useBp + "/DP" + cpu.useDp + (cpu.kishiOn ? "/起死回生" : "") + ")" +
            " → " + resultLabel +
            (kishiSuccess ? "：LIFE入れ替え" : (damage > 0 ? "：" + loser.name + " に " + damage + " ダメージ" : "")),
            winner === null ? "draw" : (winner === player ? "win" : "lose")
        );

        // 使ったポイントの消費・起死回生の使用済み処理
        [player, cpu].forEach(function (f) {
            f.bp -= f.useBp;
            f.dp -= f.useDp;
            if (f.kishiOn) {
                f.kishiUsed = true;
                f.kishiOn = false;
            }
        });

        $("#message").text(message);
        $("#breakdown").text(breakdown);

        // 演出
        if (kishiSuccess) {
            restartAnimation($("body"), "kishi-flash");
            restartAnimation($("#" + idOf(winner)), "glow");
        } else if (damage > 0) {
            const $target = $("#" + idOf(loser));
            restartAnimation($target, "shake");
            $("#" + idOf(loser) + "-pop").text("-" + damage);
            restartAnimation($("#" + idOf(loser) + "-pop"), "pop");
        }

        state.turn++;
        // 次のターンの選択値を残量に合わせて調整
        setSelector("bp", Math.min(getSelector("bp"), player.bp));
        setSelector("dp", Math.min(getSelector("dp"), player.dp));
        render();

        setTimeout(function () {
            busy = false;
            checkRoundEnd();
            render();
        }, 700);
    }

    function checkRoundEnd() {
        const player = state.player;
        const cpu = state.cpu;
        if (player.life > 0 && cpu.life > 0) return;

        const roundWinner = player.life > 0 ? player : cpu;
        roundWinner.roundWins++;
        addLog("ROUND " + state.round + "：" + roundWinner.name + " の勝ち", "round");

        if (roundWinner.roundWins >= ROUNDS_TO_WIN) {
            state.phase = "gameEnd";
            const win = roundWinner === player;
            showOverlay(
                win ? "YOU WIN!!" : "YOU LOSE…",
                "ラウンド " + player.roundWins + " - " + cpu.roundWins +
                "　/　ターン勝利 " + player.turnWins + " - " + cpu.turnWins,
                "もう一度遊ぶ",
                win ? "win" : "lose"
            );
        } else {
            state.phase = "roundEnd";
            const win = roundWinner === player;
            showOverlay(
                "ROUND " + state.round + " " + (win ? "WIN!" : "LOSE…"),
                "ラウンド勝利数　YOU " + player.roundWins + " - " + cpu.roundWins + " CPU",
                "次のラウンドへ",
                win ? "win" : "lose"
            );
        }
    }

    // ---------- 画面表示 ----------

    function idOf(f) {
        return f === state.player ? "player" : "cpu";
    }

    function render() {
        if (state === null) return;
        $("#round-no").text(state.round);
        $("#turn-no").text(state.turn);
        $("#cpu-type-label").text(PERSONALITIES[state.personality].name);

        [state.player, state.cpu].forEach(function (f) {
            const id = idOf(f);
            $("#" + id + "-life-hearts").html(
                '<span class="on">' + "♥".repeat(f.life) + "</span>" +
                '<span class="off">' + "♥".repeat(MAX_LIFE - f.life) + "</span>"
            );
            $("#" + id + "-life").text(f.life + "/" + MAX_LIFE);
            $("#" + id + "-bp").text(f.bp + "/" + MAX_POINT);
            $("#" + id + "-dp").text(f.dp + "/" + MAX_POINT);
            $("#" + id + "-bp-bar").css("width", (f.bp / MAX_POINT * 100) + "%");
            $("#" + id + "-dp-bar").css("width", (f.dp / MAX_POINT * 100) + "%");
            $("#" + id + "-round-wins").text(
                "★".repeat(f.roundWins) + "☆".repeat(Math.max(0, ROUNDS_TO_WIN - f.roundWins))
            );
            $("#" + id + "-turn-wins").text(f.turnWins);
            $("#" + id + "-kishi-badge").toggleClass("hidden", !f.kishiUsed);
            $("#" + id).toggleClass("pinch", f.life === 1);
        });

        // ポイント選択欄（残量0なら0で固定）
        const player = state.player;
        updateSelectorRange("bp", player.bp);
        updateSelectorRange("dp", player.dp);

        // 起死回生ボタン
        const kishiOk = canUseKishi(player, state.cpu);
        if (!kishiOk) player.kishiOn = false;
        $("#kishi-btn")
            .prop("disabled", !kishiOk || busy || state.phase !== "select")
            .toggleClass("active", player.kishiOn)
            .toggleClass("ready", kishiOk && !player.kishiOn);
        $("#kishi-hint").text(
            player.kishiUsed ? "このラウンドは使用済み"
                : player.kishiOn ? "発動中！じゃんけんに勝てば LIFE 逆転"
                    : kishiOk ? "使える！押して発動"
                        : "LIFE 1・BP 0・DP 0・相手 LIFE 2以上で使える"
        );

        $("#hands").toggleClass("disabled", busy || state.phase !== "select");
    }

    function updateSelectorRange(key, max) {
        const $input = $("#sel-" + key);
        $input.attr("max", max);
        $("#sel-" + key + "-max").text(max);
        const fixed = max === 0;
        $input.prop("disabled", fixed);
        $(".selector[data-target=" + key + "]").toggleClass("fixed", fixed);
        if (getSelector(key) > max) setSelector(key, max);
    }

    function getSelector(key) {
        return parseInt($("#sel-" + key).val(), 10) || 0;
    }

    function setSelector(key, value) {
        const max = state ? state.player[key] : MAX_POINT;
        const v = Math.max(0, Math.min(max, value));
        $("#sel-" + key).val(v);
        $("#sel-" + key + "-val").text(v);
    }

    function stepSelector(key, delta) {
        if (busy || state === null || state.phase !== "select") return;
        setSelector(key, getSelector(key) + delta);
    }

    function addLog(text, type) {
        $("<li>").addClass(type).text(text).prependTo("#log-list");
    }

    function showOverlay(title, text, buttonLabel, type) {
        $("#overlay-title").text(title);
        $("#overlay-text").text(text);
        $("#overlay-btn").text(buttonLabel);
        $("#overlay").removeClass("hidden win lose").addClass(type);
    }

    // CSSアニメーションを最初から再生し直す
    function restartAnimation($el, className) {
        $el.removeClass(className);
        $el.each(function () { void this.offsetWidth; });
        $el.addClass(className);
    }

    function toggleKishi() {
        if (busy || state === null || state.phase !== "select") return;
        if (!canUseKishi(state.player, state.cpu)) return;
        state.player.kishiOn = !state.player.kishiOn;
        render();
    }

    function startGame(type) {
        initGame(type);
        $("#start-screen").addClass("hidden");
        $("#battle-screen").removeClass("hidden");
    }

    function onOverlayButton() {
        $("#overlay").addClass("hidden");
        if (state.phase === "roundEnd") {
            state.round++;
            initRound();
        } else if (state.phase === "gameEnd") {
            state = null;
            $("#battle-screen").addClass("hidden");
            $("#start-screen").removeClass("hidden");
        }
    }

    // ---------- イベント ----------

    $(".personality").on("click", function () {
        startGame($(this).data("type"));
    });

    $("#hands li").on("click", function () {
        play($(this).data("hand"));
    });

    $(".selector .step").on("click", function () {
        const key = $(this).closest(".selector").data("target");
        stepSelector(key, parseInt($(this).data("delta"), 10));
    });

    $("#sel-bp, #sel-dp").on("input change", function () {
        const key = this.id.replace("sel-", "");
        setSelector(key, getSelector(key));
    });

    $("#kishi-btn").on("click", toggleKishi);
    $("#overlay-btn").on("click", onOverlayButton);

    // キーボード操作
    $(document).on("keydown", function (e) {
        const key = e.key.toLowerCase();

        // オーバーレイ表示中は Enter / Space のみ
        if (!$("#overlay").hasClass("hidden")) {
            if (key === "enter" || key === " ") {
                e.preventDefault();
                onOverlayButton();
            }
            return;
        }

        // スタート画面：1〜4 で性格を選ぶ
        if (state === null) {
            const types = ["aggressive", "defensive", "balanced", "random"];
            const idx = ["1", "2", "3", "4"].indexOf(key);
            if (idx >= 0) startGame(types[idx]);
            return;
        }

        if (e.repeat && ["1", "2", "3", "k"].indexOf(key) >= 0) return;

        switch (key) {
            case "1": play("グー"); break;
            case "2": play("チョキ"); break;
            case "3": play("パー"); break;
            case "q": stepSelector("bp", -1); break;
            case "w": stepSelector("bp", 1); break;
            case "a": stepSelector("dp", -1); break;
            case "s": stepSelector("dp", 1); break;
            case "k": toggleKishi(); break;
            default: return;
        }
        e.preventDefault();
    });
});
