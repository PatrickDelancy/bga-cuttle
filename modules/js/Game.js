let CuttlePlayers = {
    myId: 0,
    players: {},
    playerOrder: [],
    handLimit: 0,
    isSpectator: false,
    dealerId: null,
    setup: function (gamedatas) {
        this.myId = gamedatas.current_player_id;
        this.playerOrder = gamedatas.playerorder;
        this.players = gamedatas.players;
        this.handLimit = gamedatas.globals.HAND_LIMIT;
        this.isSpectator = !Object.keys(gamedatas.players).includes('' + this.myId);
        this.dealerId = gamedatas.dealer_id;
    },
    getPlayer: function (playerId) {
        return this.players[playerId];
    },
    getPlayers: function () {
        if (this.playerOrder.length == Object.values(this.players).length)
            return this.playerOrder.map(id => this.players[id]);
        return Object.values(this.players);
    },
    getPlayerIds: function () {
        return Object.keys(this.players);
    },
    setReturnedCardId: function (playerId, cardId) {
        this.players[playerId].returned_card_id = cardId;
    },
    getReturnedCardId: function (playerId) {
        return this.players[playerId]?.returned_card_id;
    },
    setPlayerShield: function (playerId, shielded) {
        this.players[playerId].shielded = shielded;
    },
    getPlayerShield: function (playerId) {
        return this.players[playerId]?.shielded;
    },
    getHandLimit: function (playerId) {
        return this.handLimit;
    },
    getPlayerHasSpyglass: function (playerId) {
        return CuttleCards.getCardStock('effects', playerId)?.getCards().find(c => c.type == 8) != null;
    }
};

let CuttleRules = {
    rulesSetName: null,
    winningScore: 0,
    discardToDraw_5: true,
    drawCount_5: 3,
    drawAndPlayCount_7: 2,
    returnedCardUnplayable: true,
    targetKingPoints: [21, 14, 10, 7, 4],
    useJokers: false,
    foursRandom: false,
    deckNines: false,
    nineTargetAny: false,
    setup: function (gamedatas) {
        this.rulesSetName = gamedatas['rules_set_name'];
        this.winningScore = gamedatas['winning_score'];
        this.useJokers = gamedatas.globals['USE_JOKERS'] || false;
        this.discardToDraw_5 = gamedatas.globals['5_DISCARD_TO_DRAW'];
        this.drawCount_5 = gamedatas.globals['5_DRAW_COUNT'];
        this.drawAndPlayCount_7 = gamedatas.globals['DRAW_AND_PLAY_COUNT'];
        this.returnedCardUnplayable = gamedatas.globals['RETURNED_CARD_UNPLAYABLE'];
        this.foursRandom = gamedatas.globals['FOURS_RANDOM'];
        this.deckNines = gamedatas.globals['DECK_NINES'];
        this.targetKingPoints = gamedatas.globals['TARGET_KING_POINTS'];
        this.nineTargetAny = gamedatas.globals['9_TARGET_ANY'];
    }
};

let CuttleCards = {
    card_data: {},
    card_names: {},
    rules_set: 0,
    manager: null,
    stocks: {},
    setup: function (gamedatas) {
        this.card_data = gamedatas.card_data;
        this.card_names = gamedatas.card_names;
        this.rules_set = gamedatas.rules_set;
    },
    getCardData: function (card = null) {
        if (card == null)
            return Object.values(this.card_data)
                .filter(d => CuttleRules.useJokers || d.type != 15)
                .map(d => this.getCardData(d));
        let data = this.card_data[card?.type];
        let suffixes = [];
        if (CuttleRules.deckNines || CuttleRules.foursRandom) {
            suffixes.push("-" + this.rules_set + (CuttleRules.foursRandom ? "-110" : "") + (CuttleRules.deckNines ? "-111" : ""));
            suffixes.push("-" + this.rules_set + (CuttleRules.foursRandom ? "-110" : ""));
            suffixes.push("-" + this.rules_set + (CuttleRules.deckNines ? "-111" : ""));
            suffixes.push((CuttleRules.foursRandom ? "-110" : "") + (CuttleRules.deckNines ? "-111" : ""));
            suffixes.push((CuttleRules.foursRandom ? "-110" : ""));
            suffixes.push((CuttleRules.deckNines ? "-111" : ""));
        }
        suffixes.push("-" + this.rules_set);
        for (let key of Object.keys(data || {}).filter(k => !/\-\d$/.test(k))) {
            data[key] = suffixes.reduce((out, c) => out || data[key + c], null) || data[key];
        }
        return data;
    },
    getCardName: function (card) { return this.card_names[card?.type]; },
    // whether a card is protected by a Queen shield, based on the live cards currently in its stock
    // (a Queen doesn't protect itself, it takes another Queen in play to shield it)
    isCardShielded: function (card, allStockCards) {
        if (card.type == 12)
            return allStockCards.some(c => c.type == 12 && c.id != card.id);
        return true;
    },
    // re-evaluates and re-renders the shieldable status of already in-play Queens for a player
    refreshQueenShields: function (playerId) {
        const stock = this.getCardStock('effects', playerId);
        if (!stock)
            return;
        const queens = stock.getCards().filter(c => c.type == 12);
        for (const queen of queens) {
            const shieldable = queens.some(other => other.id != queen.id);
            if (queen.shieldable !== shieldable) {
                queen.shieldable = shieldable;
                this.manager.updateCardInformations(queen);
            }
        }
    },
    refreshAllQueenShields: function () {
        for (const playerId of CuttlePlayers.getPlayerIds()) {
            this.refreshQueenShields(playerId);
        }
    },
    createCardManager: function (BgaAnimations, BgaCards) {
        const animations = [BgaAnimations, BgaAnimations.BgaAnimations, BgaAnimations.default]
            .find(module => typeof module?.Manager == 'function');
        const cards = [BgaCards, BgaCards.BgaCards, BgaCards.default]
            .find(module => typeof module?.Manager == 'function');
        if (!animations || !cards)
            throw new Error('Unable to load the official BgaAnimations/BgaCards managers');
        const animationManager = new animations.Manager({
            animationsActive: () => window.gameui.bgaAnimationsActive(),
        });
        this.manager = new cards.Manager({
            animationManager,
            type: 'mygame-card',
            getId: (card) => `card-${card.id}`,
            setupDiv: (card, div) => {
                div.classList.add('mygame-card');
                div.insertAdjacentHTML('beforeend', '<div class="nest-anchor"></div>');
                if (card.type)
                    div.classList.add(`card-type-${card.type}`);
                div.classList.toggle(`shieldable`, !!card.shieldable);
            },
            setupFrontDiv: (card, div) => {
                if (card.type)
                    div.parentElement.parentElement.classList.add(`card-type-${card.type}`);
                div.parentElement.parentElement.classList.toggle(`shieldable`, !!card.shieldable);
                div.classList.add('mygame-card-front');
                div.style.backgroundPositionY = `${(card.type_arg - 1) * 100 / 3}%`;
                div.style.backgroundPositionX = `${(card.type - 1) * 100 / 14}%`;
                const tooltipHtml = this.getCardInfoMarkup(card);
                if (tooltipHtml) {
                    window.gameui.addTooltipHtml(div.id, tooltipHtml, 500);
                }
            },
            setupBackDiv: (card, div) => {
                div.classList.add('mygame-card-back');
            },
            isCardVisible: card => Boolean(card.type),
            cardWidth: 100,
            cardHeight: 150,
            cardBorderRadius: '7px',
        });
        return this.manager;
    },
    createPlayerHandStock: function (HandStock, ...args) {
        const prototype = HandStock.prototype;
        const originalWatchFloatingState = prototype.watchFloatingState;
        prototype.watchFloatingState = () => { };
        let handStock;
        try {
            handStock = new HandStock(...args);
        }
        finally {
            prototype.watchFloatingState = originalWatchFloatingState;
        }
        handStock.holder.style.setProperty('--bga-cards_hand-stock-height', `150px`);
        return handStock;
    },
    enableCardParenting: function (stock) {
        const originalAddCards = stock.addCards.bind(stock);
        stock.addCards = async (cards, settings, shift) => {
            let success = await originalAddCards(cards, settings, shift);
            for (let card of cards.filter(c => c.parent_card_id)) {
                let el = CuttleCards.manager.getCardElement(card);
                let parentEl = CuttleCards.manager.getCardElement({ id: card.parent_card_id });
                let nestAnchor = parentEl.querySelector(".nest-anchor");
                nestAnchor.appendChild(el);
            }
            return success;
        };
    },
    getCardInfoMarkup: function (card) {
        let cardData = this.getCardData(card);
        if (!cardData)
            return '';
        let markup = "".concat('<div class="cardInfo">', '<div>' + _('*Card*: ${name}') + '</div>', cardData.points ? '<div>' + _('*Points*: ${points}') + '</div>' : '', cardData.effect_type ? '<div>' + _('*Effect Type*: ${effect_type}') + '</div>' : '', cardData.effect_help ? '<div>' + _('*Effect*: ${effect_help}') + '</div>' : '', '</div>');
        return dojo.string.substitute(bga_format(_(markup), { '*': (t) => '<b>' + t + '</b>' }), {
            name: cardData?.name,
            points: cardData?.points,
            effect_type: cardData?.effect_type,
            effect_help: cardData?.effect_help
        });
    },
    setCardStock: function (name, playerId, stock) {
        if (typeof (playerId) == 'object') {
            stock = playerId;
            playerId = undefined;
        }
        let key = `${playerId ? playerId : ''}${name}`;
        this.stocks[key] = stock;
        return stock;
    },
    getCardStock: function (name, playerId) {
        return this.stocks[`${playerId ? playerId : ''}${name}`];
    },
    getSelectionMode: function (stock) {
        return stock?.getSelectionMode() || 'none';
    },
    isCardSelectable: function (card) {
        const stock = this.manager.getCardStock(card);
        return CuttleCards.getSelectionMode(stock) != "none" && stock.isSelectable(card);
    },
    disableAllSelectionModes: function () {
        let playerHeaderEls = document.querySelectorAll(`.playertableheader.selectable`);
        Array.from(playerHeaderEls).forEach(playerHeaderEl => {
            playerHeaderEl.classList.toggle('selectable', false);
            playerHeaderEl.onclick = null;
        });
        Object.values(this.stocks).forEach(stock => {
            stock.onSelectionChange = null;
            stock.unselectAll();
            stock.setSelectionMode('none');
            stock.setOpened?.(false);
            // guard so a single stock without an element can't abort clearing the rest
            const element = stock.getElement?.();
            if (element) {
                element.classList.remove('playing-blockable-card');
                delete element.dataset.selectreason;
            }
        });
    },
    resetDeck: async function () {
        const tableEl = document.getElementById('table');
        tableEl.appendChild(document.getElementById('cardCommands'));
        tableEl.appendChild(document.getElementById('cardTargetCommands'));
        const deck = this.getCardStock('deck');
        this.disableAllSelectionModes();
        Object.values(this.stocks).forEach(stock => {
            stock.getCards().slice().forEach(card => this.manager.removeCard(card));
        });
        await deck.setCardNumber(52);
        return deck;
    },
    getRootCard: function (card, cards) {
        if (card?.parent_card_id) {
            return this.getRootCard(cards.find(c => c.id == card.parent_card_id), cards) || card;
        }
        else {
            return card;
        }
    },
    getAllAncestors: function (card, cards) {
        if (card?.parent_card_id) {
            let parent = cards.find(c => c.id == card.parent_card_id);
            return parent ? [parent, ...this.getAllAncestors(parent, cards)] : [];
        }
        return [];
    },
    getAllDescendants: function (card, cards) {
        let child = cards.find(c => c.parent_card_id == card.id);
        if (child) {
            return [...this.getAllDescendants(child, cards), child];
        }
        return [];
    },
    canAddCardToHand: function (playerId = CuttlePlayers.myId, replacingCardId = null) {
        const handLimit = CuttlePlayers.getHandLimit(playerId);
        if (handLimit == 0)
            return true;
        const handCards = this.getCardStock('hand', playerId).getCards();
        const freesHandSlot = replacingCardId != null && handCards.some(card => card.id == replacingCardId);
        return handCards.length - (freesHandSlot ? 1 : 0) < handLimit;
    },
    updateCardPlayability: function (card) {
        let currentPlayerId = CuttlePlayers.myId;
        let playability = {};
        let targets = null;
        // cannot play a card on the turn after it was returned to your hand
        if (CuttlePlayers.getReturnedCardId(currentPlayerId) == card.id) {
            playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.returned || "");
        }
        else {
            playability.playableForPoints = card.points > 0;
            if (card.points > 0) {
                for (var $playerId of CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId)) {
                    let weakerPointCards = CuttleCards
                        .getCardStock('points', $playerId)
                        .getCards()
                        .filter(c => card.strength > c.strength);
                    if (weakerPointCards.length == 0) {
                        playability.scuttle_reason = _('No active point cards are weaker than this one');
                    }
                    else {
                        playability.playableForScuttle = true;
                        break;
                    }
                }
            }
            switch (card.type) {
                case 1: { // Ace - if there are any point cards on the table
                    for (var $playerId of CuttlePlayers.getPlayerIds()) {
                        if (!CuttleCards.getCardStock('points', $playerId).isEmpty()) {
                            playability.playableForEffect = true;
                            break;
                        }
                    }
                    if (!playability.playableForEffect) {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notargets || "");
                    }
                    break;
                }
                case 2: { // Can target permanent effects in opponents field
                    for (var $playerId of CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId)) {
                        let allEffectsCards = CuttleCards.getCardStock('effects', $playerId).getCards();
                        // only the topmost card in a stack (base effect or topmost Joker) can be scrapped
                        let effectsCards = allEffectsCards.filter(c => !allEffectsCards.some(other => other.parent_card_id == c.id));
                        let allPointCards = CuttleCards.getCardStock('points', $playerId).getCards();
                        // only the topmost Jack in a stack can be scrapped
                        let selectablePointCards = allPointCards.filter(c => (c.points || 0) == 0 && !allPointCards.some(other => other.parent_card_id == c.id));
                        if (effectsCards.length > 0 || selectablePointCards.length > 0) {
                            targets = targets || {};
                            targets.players = targets.players || {};
                            targets.players[$playerId] = {
                                effects: effectsCards.map(c => c.id),
                                points: selectablePointCards.map(c => c.id)
                            };
                            playability.playableForEffect = true;
                        }
                        else {
                            playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notargets || "");
                        }
                    }
                    break;
                }
                case 3: {
                    let cards = CuttleCards.getCardStock('discard').getCards();
                    if (cards.length > 0 && this.canAddCardToHand(currentPlayerId, card.id)) {
                        targets = targets || {};
                        targets.discardPile = cards.map(c => c.id);
                        playability.playableForEffect = true;
                    }
                    else {
                        playability.effect_reason = cards.length == 0
                            ? _(this.getCardData(card)?.unplayable_reasons?.nodiscard || "")
                            : _('Your hand is full');
                    }
                    break;
                }
                case 4: {
                    let otherPlayers = CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId);
                    for (let playerId of otherPlayers) {
                        if (CuttleCards.getCardStock('hand', playerId).getCards().length) {
                            targets = targets || {};
                            targets.players = otherPlayers;
                            playability.playableForEffect = true;
                        }
                    }
                    if (!playability.playableForEffect) {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notargets || "");
                    }
                    break;
                }
                case 5: {
                    if (CuttleCards.getCardStock('deck').getCards().length > 0) {
                        if (CuttleRules.discardToDraw_5) {
                            let cards = CuttleCards.getCardStock('hand', currentPlayerId)
                                .getCards().filter(c => c.id != card.id);
                            if (cards.length > 0) {
                                targets = targets || {};
                                targets.players = targets.players || {};
                                targets.players[currentPlayerId] = { hand: cards.map(c => c.id) };
                            }
                        }
                        playability.playableForEffect = true;
                    }
                    else {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.nodeck || "");
                    }
                    break;
                }
                case 6: {
                    for (var $playerId of CuttlePlayers.getPlayerIds()) {
                        let effectCardsInPoints = CuttleCards.getCardStock('points', $playerId)
                            .getCards().filter(c => c.type == 11);
                        if (effectCardsInPoints.length > 0 || !CuttleCards.getCardStock('effects', $playerId).isEmpty()) {
                            playability.playableForEffect = true;
                            break;
                        }
                    }
                    if (!playability.playableForEffect) {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notargets || "");
                    }
                    break;
                }
                case 7: {
                    if (!CuttleCards.getCardStock('deck').isEmpty()) {
                        playability.playableForEffect = true;
                    }
                    else {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.nodeck || "");
                    }
                    break;
                }
                case 8: {
                    playability.playableForEffect = true;
                    break;
                }
                case 9: {
                    for (var $playerId of CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId)) {
                        let effectsCards = CuttleCards.getCardStock('effects', $playerId).getCards();
                        let allPointCards = CuttleCards.getCardStock('points', $playerId).getCards();
                        let selectablePointCards = CuttleRules.nineTargetAny ? allPointCards.slice() : allPointCards.filter(c => (c.points || 0) == 0);
                        for (let i = selectablePointCards.length; i > 0; i--) {
                            selectablePointCards.push(...CuttleCards.getAllAncestors(selectablePointCards[i - 1], allPointCards));
                        }
                        if (effectsCards.length > 0 || selectablePointCards.length > 0) {
                            targets = targets || {};
                            targets.players = targets.players || {};
                            targets.players[$playerId] = {
                                effects: effectsCards.map(c => c.id),
                                points: selectablePointCards.map(c => c.id)
                            };
                            playability.playableForEffect = true;
                        }
                    }
                    if (!playability.playableForEffect) {
                        playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notarget || "");
                    }
                    break;
                }
                case 11: { // Jack
                    for (var $playerId of CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId)) {
                        let allPointCards = CuttleCards.getCardStock('points', $playerId).getCards();
                        let cards = allPointCards.filter(c => c.points > 0);
                        if (cards.length > 0) {
                            targets = targets || {};
                            targets.players = targets.players || {};
                            for (let i = cards.length; i > 0; i--)
                                cards.push(...CuttleCards.getAllDescendants(cards[i - 1], allPointCards));
                            targets.players[$playerId] = { points: cards.map(c => c.id) };
                            playability.playableForEffect = true;
                        }
                        else {
                            playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notarget || "");
                        }
                    }
                    break;
                }
                case 12: { // Queen
                    playability.playableForEffect = true;
                    break;
                }
                case 13: { // King
                    playability.playableForEffect = true;
                    break;
                }
                case 15: { // Joker
                    for (var $playerId of CuttlePlayers.getPlayerIds().filter(id => id != currentPlayerId)) {
                        let allEffectsCards = CuttleCards.getCardStock('effects', $playerId).getCards();
                        let cards = allEffectsCards.filter(c => c.type != 15);
                        if (cards.length > 0) {
                            targets = targets || {};
                            targets.players = targets.players || {};
                            for (let i = cards.length; i > 0; i--)
                                cards.push(...CuttleCards.getAllDescendants(cards[i - 1], allEffectsCards));
                            targets.players[$playerId] = { effects: cards.map(c => c.id) };
                            playability.playableForEffect = true;
                        }
                        else {
                            playability.effect_reason = _(this.getCardData(card)?.unplayable_reasons?.notarget || "");
                        }
                    }
                    break;
                }
            }
        }
        let updatedCard = { ...card, playability, targets };
        CuttleCards.manager.updateCardInformations(updatedCard);
        return updatedCard;
    },
};

let CuttleStates = {};
{
    class PlayerChooseAction {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive || this.game.isReadOnly())
                return;
            const playerHand = CuttleCards.getCardStock('hand', CuttlePlayers.myId);
            const handCards = playerHand.getCards().map(c => CuttleCards.updateCardPlayability(c));
            const deck = CuttleCards.getCardStock('deck');
            const handLimit = CuttlePlayers.getHandLimit(CuttlePlayers.myId);
            if ((handLimit == 0 || handCards.length < handLimit) && deck.getCardNumber() > 0)
                deck.setSelectionMode('single');
            playerHand.onSelectionChange = this.game.onSelectionChangeChooseAction.bind(this.game);
            playerHand.setSelectionMode('single', handCards.filter(c => c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect));
        }
        onLeavingState() {
            if (this.game._switchingToCardActionState) {
                delete this.game._switchingToCardActionState;
                return;
            }
            CuttleCards.disableAllSelectionModes();
        }
        onUpdateActionButtons(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive)
                return;
            const stateArgs = args?.args ?? args ?? {};
            const playerHand = CuttleCards.getCardStock('hand', CuttlePlayers.myId);
            const handCards = playerHand.getCards().map(c => CuttleCards.updateCardPlayability(c));
            playerHand.onSelectionChange = this.game.onSelectionChangeChooseAction.bind(this.game);
            playerHand.setSelectionMode('single', handCards.filter(c => c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect));
            const deck = CuttleCards.getCardStock('deck');
            if (deck.getCardNumber() > 0) {
                deck.setSelectionMode('single');
                const drawButton = this.game.addActionButton('actDrawCard-btn', _('Draw a card'), () => this.game.onDrawPileClick());
                const handLimit = CuttlePlayers.getHandLimit(CuttlePlayers.myId);
                if (handLimit > 0 && CuttleCards.getCardStock('hand', CuttlePlayers.myId).getCards().length >= handLimit)
                    drawButton?.classList.add('disabled');
                return;
            }
            const passCount = stateArgs.passCount || 0;
            this.game.addActionButton('actPass-btn', passCount >= 2
                ? _('Pass (3/3 - Round will end in a tie)')
                : _('Pass (${count}/3)').replace('${count}', passCount + 1), () => this.game.bga.actions.performAction('actPass'), null, null, 'gray');
        }
    }
    class PlayerFromStaging {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive || this.game.isReadOnly())
                return;
            const lineCards = CuttleCards.getCardStock('staging').getCards().map(c => CuttleCards.updateCardPlayability(c));
            let playableCards = lineCards.filter(c => c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect);
            if (playableCards.length == 0) {
                playableCards = lineCards.map(c => {
                    c.playability.playableForDiscard = true;
                    return c;
                });
            }
            const staging = CuttleCards.getCardStock('staging');
            staging.onSelectionChange = this.game.onSelectionChangeChooseAction.bind(this.game);
            staging.setSelectionMode('single', playableCards);
        }
        onLeavingState() {
            CuttleCards.disableAllSelectionModes();
        }
    }
    class PlayerForcedDiscard {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive || this.game.isReadOnly())
                return;
            const playerHand = CuttleCards.getCardStock('hand', CuttlePlayers.myId);
            const handSize = playerHand.getCards().length;
            playerHand.setSelectionMode('multiple');
            playerHand.getElement().dataset.selectreason = 'discard';
            playerHand.onSelectionChange = (selection) => {
                if (selection.length >= 2 || selection.length >= handSize) {
                    playerHand.setSelectableCards(selection);
                    dojo.removeClass('actDiscard-btn', 'disabled');
                }
                else {
                    playerHand.setSelectableCards();
                    dojo.addClass('actDiscard-btn', 'disabled');
                }
            };
            this.onUpdateActionButtons(args, isCurrentPlayerActive);
        }
        onLeavingState() {
            CuttleCards.disableAllSelectionModes();
        }
        onUpdateActionButtons(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive)
                return;
            this.game.addActionButton('actDiscard-btn', _('Discard selected cards'), () => {
                const cards = CuttleCards.getCardStock('hand', this.game.getCurrentPlayerId()).getSelection();
                const params = cards.reduce((result, card, index) => ({
                    ...result,
                    [`cardId${index > 0 ? index + 1 : ''}`]: card.id
                }), {});
                this.game.bga.actions.performAction('actPlayDiscard', params);
            }, null, null, 'blue');
            dojo.addClass('actDiscard-btn', 'disabled');
        }
    }
    class PlayersBlockOneOff {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onLeavingState() {
            CuttleCards.disableAllSelectionModes();
        }
        onEnteringState(args, isCurrentPlayerActive) {
            CuttleCards.disableAllSelectionModes();
            if (!this.game.cardStocksReady || this.game.isReadOnly())
                return;
            this.onPlayerActivationChange(args, isCurrentPlayerActive);
        }
        onPlayerActivationChange(args, isCurrentPlayerActive) {
            this.onUpdateActionButtons(args, isCurrentPlayerActive);
        }
        onUpdateActionButtons(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive)
                return;
            const stateArgs = args?.args ?? args ?? {};
            const blockableActions = stateArgs.blockableActions || [];
            const handCardsThatCanBlock = CuttleCards
                .getCardStock('hand', this.game.getCurrentPlayerId())
                .getCards()
                .filter(card => card.type == 2 && !blockableActions.find(action => action.cardId == card.id));
            for (const card of handCardsThatCanBlock) {
                this.game.addActionButton(`actBlockOneOff${card.id}-btn`, dojo.string.substitute(_('Block with ${card_name}'), { card_name: card.name }), () => this.game.bga.actions.performAction('actBlockOneOff', { cardId: card.id }));
            }
            this.game.addActionButton('actAllowOneOff-btn', _('Allow'), () => {
                this.game.stopActionTimer();
                this.game.bga.actions.performAction('actAllowOneOff');
            }, null, null, 'gray');
            if (handCardsThatCanBlock.length == 0) {
                this.game.bga.statusBar.setTitle(_('${you} do not have any 2\'s to block this effect'), {});
                if (this.game.getGameUserPreference(101) == 1)
                    this.game.startActionTimer('actAllowOneOff-btn', 12, 1);
            }
        }
    }
    class ChooseCardAction {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            const stateArgs = args?.args ?? args ?? {};
            this.game.clientCardActionCardId = stateArgs.cardId || this.game.clientCardActionCardId;
            if (isCurrentPlayerActive !== false)
                this.game.renderChooseCardActionButtons();
        }
        onUpdateActionButtons() {
            this.game.renderChooseCardActionButtons();
        }
    }
    class ConfirmScuttle {
        constructor(game, bga) {
            this.game = game;
            this.bga = bga;
            this.game = game;
            this.bga = bga;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            if (isCurrentPlayerActive !== false)
                this.game.renderClientScuttleButtons();
        }
        onUpdateActionButtons() {
            this.game.renderClientScuttleButtons();
        }
    }
    class ConfirmEffect {
        constructor(game, bga, stateName) {
            this.game = game;
            this.bga = bga;
            this.stateName = stateName;
            this.game = game;
            this.bga = bga;
            this.stateName = stateName;
        }
        onEnteringState(args, isCurrentPlayerActive) {
            if (isCurrentPlayerActive !== false)
                this.game.renderClientEffectButtons(this.stateName, args);
        }
        onUpdateActionButtons(args) {
            this.game.renderClientEffectButtons(this.stateName, args);
        }
    }
    CuttleStates = { PlayerChooseAction, PlayerFromStaging, PlayerForcedDiscard, PlayersBlockOneOff, ChooseCardAction, ConfirmScuttle, ConfirmEffect };
}

/**
 *------
 * BGA framework: Gregory Isabelli & Emmanuel Colin & BoardGameArena
 * cuttle implementation : © <Your name here> <Your email address here>
 *
 * This code has been produced on the BGA studio platform for use on http://boardgamearena.com.
 * See http://en.boardgamearena.com/#!doc/Studio for more information.
 * -----
 *
 * cuttle.js
 *
 * cuttle user interface script
 *
 * In this file, you are describing the logic of your user interface, in Javascript language.
 *
 */
class Game {
    getPlayerPanelElement(playerId) {
        return this.bga.playerPanels.getElement(playerId);
    }
    isCurrentPlayerActive() {
        return this.bga.players.isCurrentPlayerActive();
    }
    getCurrentPlayerId() {
        return this.bga.players.getCurrentPlayerId();
    }
    getFormattedPlayerName(playerId) {
        return this.bga.players.getFormattedPlayerName(playerId);
    }
    updatePageTitle() {
        this.bga.gameui.updatePageTitle?.();
    }
    setClientState(stateName, state) {
        this.bga.states.setClientState(stateName, state);
    }
    restoreServerGameState() {
        this.bga.states.restoreServerGameState();
    }
    isReadOnly() {
        return this.bga.players.isCurrentPlayerSpectator()
            || typeof g_replayFrom !== 'undefined'
            || typeof g_archive_mode !== 'undefined' && !!g_archive_mode;
    }
    getGameUserPreference(preferenceId) {
        return this.bga.userPreferences.get(preferenceId);
    }
    notif_newRound(args) { return this.implementation.notif_newRound.call(this, args); }
    notif_endRound(args) { return this.implementation.notif_endRound.call(this, args); }
    notif_passed(args) { return this.implementation.notif_passed.call(this, args); }
    notif_cardPlayed(args) { return this.implementation.notif_cardPlayed.call(this, args); }
    notif_cardPlayed_3(args) { return this.implementation.notif_cardPlayed_3.call(this, args); }
    notif_cardDrawnSelf(args) { return this.implementation.notif_cardDrawnSelf.call(this, args); }
    notif_cardDrawn(args) { return this.implementation.notif_cardDrawn.call(this, args); }
    notif_cardPlaying(args) { return this.implementation.notif_cardPlaying.call(this, args); }
    notif_revealHand(args) { return this.implementation.notif_revealHand.call(this, args); }
    notif_effectBlocked(args) { return this.implementation.notif_effectBlocked.call(this, args); }
    notif_effectAllowed(args) { return this.implementation.notif_effectAllowed.call(this, args); }
    constructor(bga) {
        this.implementation = {
            cardWidth: 110,
            cardHeight: 150,
            initialize: function () {
                console.log('cuttle constructor');
                this.stateHandlers = {
                    playerChooseAction: new CuttleStates.PlayerChooseAction(this, this.bga),
                    playerFromStaging: new CuttleStates.PlayerFromStaging(this, this.bga),
                    playerForcedDiscard: new CuttleStates.PlayerForcedDiscard(this, this.bga),
                    playersBlockOneOff: new CuttleStates.PlayersBlockOneOff(this, this.bga),
                    client_chooseCardAction: new CuttleStates.ChooseCardAction(this, this.bga),
                    client_confirmScuttle_playerChooseAction: new CuttleStates.ConfirmScuttle(this, this.bga),
                    client_confirmScuttle_playerFromStaging: new CuttleStates.ConfirmScuttle(this, this.bga),
                    client_confirmEffect_playerChooseAction: new CuttleStates.ConfirmEffect(this, this.bga, 'client_confirmEffect_playerChooseAction'),
                    client_confirmEffect_playerFromStaging: new CuttleStates.ConfirmEffect(this, this.bga, 'client_confirmEffect_playerFromStaging'),
                };
                for (const [stateName, stateHandler] of Object.entries(this.stateHandlers))
                    this.bga.states.register(stateName, stateHandler);
            },
            addActionButton: function (id, label, method, destination, blinking, color) {
                const colors = { blue: 'primary', gray: 'secondary', red: 'alert' };
                const options = {
                    id,
                    color: colors[color] || 'primary',
                    disabled: typeof method != 'function',
                };
                if (blinking)
                    options.classes = 'blinking';
                if (destination) {
                    const destinationElement = document.getElementById(destination);
                    if (destinationElement)
                        options.destination = destinationElement;
                }
                return this.bga.statusBar.addActionButton(label, typeof method == 'function' ? method : () => { }, options);
            },
            /*
                setup:
                
                This method must set up the game user interface according to current game situation specified
                in parameters.
                
                The method is called each time the game interface is displayed to a player, ie:
                _ when the game starts
                _ when a player refreshes the game page (F5)
                
                "gamedatas" argument contains all datas retrieved by your "getAllDatas" PHP method.
            */
            setup: async function (gamedatas) {
                console.log("Starting game setup", gamedatas);
                this.gamedatas = gamedatas;
                this.cardStocksReady = false;
                const BgaAnimations = await importEsmLib('bga-animations', '1.x');
                const BgaCards = await importEsmLib('bga-cards', '1.x');
                CuttleCards.createCardManager(BgaAnimations, BgaCards);
                CuttlePlayers.setup(gamedatas);
                CuttleCards.setup(gamedatas);
                CuttleRules.setup(gamedatas);
                if (CuttleRules.winningScore > 0) {
                    document.querySelectorAll('.player_score_value').forEach(el => {
                        el.dataset['scoresuffix'] = '/' + CuttleRules.winningScore;
                    });
                }
                const cardData = CuttleCards.getCardData();
                let cardsHelpRows = Object
                    .values(cardData)
                    .map(v => `<tr><td>${_(v.name || '-')}</td><td>${_(v.points || '-')}</td><td>${_(v.effect_type || '-')}</td><td style="text-align: left;">${_(v.effect_help || '-')}</td></tr>`)
                    .join('');
                let rulesSetLabel = dojo.string.substitute(_('${rulesSetName} Rules'), { rulesSetName: _(CuttleRules.rulesSetName) });
                let rulesOptionsLabel = (CuttleRules.foursRandom ? `<span title="${_('Discards from 4 One-Off effect are random')}"><i class="fa6-solid fa6-4"></i><i class="fa6-solid fa6-shuffle"></i></span>` : '')
                    + (CuttleRules.deckNines ? `<span title="${_('9 One-Off effect moves cards to draw pile')}"><i class="fa6-solid fa6-9"></i><i class="fa6-solid fa6-right-to-bracket"></i></span>` : '');
                let rulesSummary = `
                    <p>${dojo.string.substitute(_('First to ${target_points} points wins the round.'), { target_points: CuttleRules.targetKingPoints[0] })}</p>
                    <p>${_('On your turn, draw a card or play a card for 1) points, 2) scuttle, or 3) effect.')}</p>
                    <p><b>${_('Scuttling')}:</b>${_('Use a point card from your hand to discard a lower-value point card from in front of your opponent. For cards with the same number value, the stronger suit wins (♠ > ♡ > ♢ > ♣).')}</p>
                    <p><b>${_('Points or Effect')}:</b>${_('Card points and effects are summarized in the following table.')}</p>
                `;
                document.getElementById('game_play_area').insertAdjacentHTML('beforeend', `
                <div id="table">
                    <button id="cardrules-help-button" data-folded="true"><h2>${rulesSetLabel}</h2><div class="rules-summary">${rulesSummary}</div><table><tbody><tr><th>Card</th><th>Points</th><th>Effect Type</th><th style="text-align: left;">Effect</th></tr>${cardsHelpRows}</tbody></table></button>
                    <div id="commonTable">
                        <div id="piles">
                            ${CuttleRules.winningScore > 1
                    ? `<div id="roundMarker">${dojo.string.substitute(_('Round ${current_round} (First to ${winning_score})'), {
                        current_round: gamedatas.current_round,
                        winning_score: CuttleRules.winningScore
                    })}</div>`
                    : ''}
                            <div id="drawpile" class="pile"></div>
                            <div id="discardpile" class="pile"></div>
                            <div id="rulesetLabel">${rulesSetLabel}${rulesOptionsLabel ? ' +' + rulesOptionsLabel : ''}</div>
                        </div>
                        <div id="discardViewWrapper"><a href="#" id="discardViewClose" class="close">${_('Close')}</a><div id="discardView"></div></div>
                        <div id="stagingLine"></div>
                        <div id="blockableActionLine"></div>
                        ${CuttlePlayers.isSpectator ? '<div id="pendingPile"></div>' : ''}
                    </div>
                    <div id="player-tables"></div>
                    <div id="cardCommands" class="card-commands"></div>
                    <div id="cardTargetCommands" class="card-commands"></div>
                </div>`);
                const helpButton = document.getElementById('cardrules-help-button');
                helpButton.addEventListener('click', () => helpButton.dataset.folded = helpButton.dataset.folded == 'true' ? 'false' : 'true');
                // NOTE: If adding a new command container (or any other element that gets moved to card elements and must be preserved),
                //      be sure to save it in the "resetDeck()" action, otherwise it might get destroyed between rounds.
                document.getElementById('cardCommands').onclick = function (e) {
                    e.stopPropagation();
                    e.preventDefault();
                    return false;
                };
                const deck = CuttleCards.setCardStock('deck', new BgaCards.Deck(CuttleCards.manager, document.getElementById('drawpile'), {
                    cardNumber: gamedatas.deckCount || 0,
                    counter: { hideWhenEmpty: false, position: 'center', extraClasses: 'text-shadow', },
                    autoUpdateCardNumber: false
                }));
                if (!CuttlePlayers.isSpectator)
                    deck.onCardClick = this.onDrawPileClick.bind(this);
                const discard = CuttleCards.setCardStock('discard', new BgaCards.AllVisibleDeck(CuttleCards.manager, document.getElementById('discardpile'), {
                    counter: { hideWhenEmpty: true, position: 'center', extraClasses: 'text-shadow', },
                    direction: 'horizontal',
                    shift: '0px'
                }));
                CuttleCards.setCardStock('discardView', new BgaCards.LineStock(CuttleCards.manager, document.getElementById('discardView')));
                document.getElementById('discardpile').onclick = this.examineDiscardPile.bind(this);
                document.getElementById('discardViewClose').onclick = this.hideDiscardPile.bind(this);
                if (gamedatas.discard)
                    await discard.addCards(Object.values(gamedatas.discard));
                const staging = CuttleCards.setCardStock('staging', new BgaCards.LineStock(CuttleCards.manager, document.getElementById(`stagingLine`)));
                if (gamedatas.staging)
                    await staging.addCards(Object.values(gamedatas.staging));
                CuttleCards.setCardStock('blockableActions', CuttleCards.createPlayerHandStock(BgaCards.HandStock, CuttleCards.manager, document.getElementById('blockableActionLine'), { cardOverlap: 25 }));
                const statusSpyglassMarkup = `<div class="playerstatus-spyglass" title="${_("This player can see the contents of other players' hands")}"><i class="fa6-solid fa6-glasses"></i></div>`;
                const statusShieldMarkup = `<div class="playerstatus-shield" title="${_("This player's active cards are protected from targeted effects")}"><i class="fa6-solid fa6-shield"></i></div>`;
                const statusDealerMarkup = `<div class="playerstatus-dealer" title="${_("This player is dealer for this round")}"><i class="fa6-regular fa6-hand"></i></div>`;
                for (const player of CuttlePlayers.getPlayers()) {
                    const isCurrentPlayer = player.id == CuttlePlayers.myId;
                    const handLimit = CuttlePlayers.getHandLimit(player.id);
                    document.getElementById('player-tables').insertAdjacentHTML(isCurrentPlayer ? 'afterbegin' : 'beforeend', `
                    <!-- BEGIN player ${player.name} -->
                    <div class="playertable playerstatus-container playerstatus-container-${player.id} ${isCurrentPlayer ? 'currentplayertable' : 'otherplayertable'}" id="playertable-${player.id}">
                        <div class="playertableheader">
                            <div class="playertablename" style="color:#${player.color}">${player.name}</div>
                            <div class="playerstatus-points">${_("Points")}: <span class="playerstatus-points-${player.id}"></span>/<span class="playerstatus-targetpoints-${player.id}"></span></div>
                            <div class="playerstatus-icons">
                                ${statusDealerMarkup}
                                ${statusSpyglassMarkup}
                                ${statusShieldMarkup}
                            </div>
                            ${isCurrentPlayer && handLimit ? `<div class="playerstatus-handlimit">${_("Hand Limit")}: <span class="playerstatus-handlimit-${player.id}">${handLimit}</span></div>` : ''}
                        </div>
                        <div class="playerfield" id="playerfield_${player.id}">
                            <div class="playerpoints" id="playerpoints_${player.id}"></div>
                            <div class="playereffects" id="playereffects_${player.id}"></div>
                        </div>
                        <div class="playerhandrow">
                            ${isCurrentPlayer ? '<div id="pendingPile"></div>' : ''}
                            <div class="playerhand" id="playerhand_${player.id}"></div>
                        </div>
                    </div>
                    <!-- END player -->`);
                    let hand = CuttleCards.setCardStock('hand', player.id, CuttleCards.createPlayerHandStock(BgaCards.HandStock, CuttleCards.manager, document.getElementById(`playerhand_${player.id}`), {
                        cardOverlap: 50,
                        sort: BgaCards.sort('type', 'type_arg'),
                        selectableCardStyle: { outlineSize: 5, outlineColor: 'orange' },
                        selectedCardStyle: { outlineSize: 5, outlineColor: 'blueviolet' }
                    }));
                    await hand.addCards(Object.values(player.hand || {}));
                    let pointStock = CuttleCards.setCardStock('points', player.id, new BgaCards.LineStock(CuttleCards.manager, document.getElementById(`playerpoints_${player.id}`), { sort: BgaCards.sort('type', 'type_arg') }));
                    CuttleCards.enableCardParenting(pointStock);
                    await pointStock.addCards(Object.values(player.point_cards || {}));
                    let effectStock = CuttleCards.setCardStock('effects', player.id, new BgaCards.LineStock(CuttleCards.manager, document.getElementById(`playereffects_${player.id}`), { sort: BgaCards.sort('type', 'type_arg') }));
                    CuttleCards.enableCardParenting(effectStock);
                    await effectStock.addCards(Object.values(player.effect_cards || {}));
                    if (!CuttlePlayers.isSpectator) {
                        hand.onCardClick = this.onCardClickedShowReason.bind(this);
                        pointStock.onCardClick = this.onCardClickedShowReason.bind(this);
                        effectStock.onCardClick = this.onCardClickedShowReason.bind(this);
                    }
                    this.getPlayerPanelElement(player.id).insertAdjacentHTML('beforeend', `
                        <div id="playerpanel_${player.id}" class="playerstatus-container playerstatus-container-${player.id}">
                            ${statusDealerMarkup}
                            <div class="playerstatus-points" title="${_("Player's current points and target points to win the round")}"><i class="fa6-solid fa6-trophy"></i> <span class="playerstatus-points-${player.id}"></span>/<span class="playerstatus-targetpoints-${player.id}"></span></div>
                            <div class="playerstatus-hand" title="${_("Number of cards in player's hand")}"><i class="fa6-solid fa6-money-bill" style="rotate: 90deg;"></i> <span class="playerstatus-cardcount-${player.id}"></span>${handLimit ? `/<span class="playerstatus-handlimit-${player.id}">${handLimit}</span>` : ''}</div>
                            ${statusSpyglassMarkup}
                            ${statusShieldMarkup}
                        </div>`);
                    this.onPlayerShieldChanged(player.id, player.shielded);
                    this.onPlayerSpyglassChanged(player.id, player.has_spyglass);
                    this.onPlayerPointsChanged(player.id, player.points);
                    this.onPlayerTargetPointsChanged(player.id, player.target_points);
                    this.onPlayerCardCountChanged(player.id, Object.values(player.hand || {}).length);
                }
                this.onDealerChanged(CuttlePlayers.dealerId);
                const pending = CuttleCards.setCardStock('pending', new BgaCards.LineStock(CuttleCards.manager, document.getElementById(`pendingPile`)));
                if (!CuttlePlayers.isSpectator)
                    pending.onCardClick = this.onCardClickedShowReason.bind(this);
                if (gamedatas.blockableActions) {
                    for (let action of gamedatas.blockableActions) {
                        await this.addCardToBlockableActions(action.card, action.playerId, action.targetCard, action.targetPlayerId);
                    }
                }
                this.setupNotifications();
                this.cardStocksReady = true;
                this.updatePageTitle();
                console.log("Ending game setup");
            },
            onCardClickedShowReason: function (card) {
                // console.log("Card clicked", card);
                // if (CuttleCards.isCardSelectable(card) && card?.playability?.reason)
                //     this.showMessage(card.playability.reason, 'info');
            },
            ///////////////////////////////////////////////////
            //// Game & client states
            // onEnteringState: this method is called each time we are entering into a new game state.
            //                  You can use this method to perform some user interface changes at this moment.
            //
            onEnteringState: function (stateName, args) {
                console.log('Entering state: ' + stateName, args);
                if (!this.cardStocksReady)
                    return;
                if (stateName == 'playerChooseAction')
                    this.stateHandlers[stateName]?.onEnteringState?.(args, this.isCurrentPlayerActive());
                if (stateName == 'gameEnd') {
                    const results = args?.args?.result;
                    const resultList = Array.isArray(results)
                        ? results
                        : results && typeof results == 'object'
                            ? Object.values(results)
                            : [];
                    for (let result of resultList) {
                        if (result?.id != null)
                            this.bga.playerPanels.getScoreCounter(result.id).setValue(parseInt(result.score));
                    }
                    return;
                }
            },
            // onLeavingState: this method is called each time we are leaving a game state.
            //                 You can use this method to perform some user interface changes at this moment.
            //
            onLeavingState: function (stateName) {
                console.log('Leaving state: ' + stateName);
                if (stateName.startsWith('client_')) {
                    this.resetCardCommands();
                    this.clearSelectablePlayerHeaders();
                    this.clearScrapReturnPreview();
                    return;
                }
                if (this.bga?.states?.getStateClass?.(stateName))
                    return;
                CuttleCards.disableAllSelectionModes();
            },
            // onUpdateActionButtons: in this method you can manage "action buttons" that are displayed in the
            //                        action status bar (ie: the HTML links in the status bar).
            //        
            onUpdateActionButtons: function (stateName, args) {
                if (stateName == 'playerChooseAction') {
                    this.stateHandlers[stateName]?.onUpdateActionButtons?.(args, this.isCurrentPlayerActive());
                    return;
                }
                if (stateName == 'client_confirmEffect_playerChooseAction' || stateName == 'client_confirmEffect_playerFromStaging')
                    return;
                this.renderClientEffectButtons(stateName, args);
            },
            renderClientEffectButtons: function (stateName, args) {
                console.log('onUpdateActionButtons: ' + stateName, args);
                if (!this.cardStocksReady)
                    return;
                if (this.isCurrentPlayerActive()) {
                    switch (stateName) {
                        case 'playerChooseAction':
                        case 'playerFromStaging':
                        case 'client_chooseCardAction':
                            break;
                        case 'client_confirmEffect_playerChooseAction': {
                            const interaction = this.clientInteraction;
                            if (interaction?.type == 'effectTargetPlayer') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    this.clearSelectablePlayerHeaders();
                                    CuttleCards.getCardStock('hand', CuttlePlayers.myId).addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.setupClientTargetPlayers();
                                break;
                            }
                            if (interaction?.type == 'effectTargetCard') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    CuttleCards.disableAllSelectionModes();
                                    CuttleCards.getCardStock('hand', CuttlePlayers.myId).addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.renderClientEffectTarget();
                                break;
                            }
                            if (interaction?.type == 'discardFromHand') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    CuttleCards.disableAllSelectionModes();
                                    const originStock = this.clientCardActionOriginState == 'playerFromStaging'
                                        ? CuttleCards.getCardStock('staging')
                                        : CuttleCards.getCardStock('hand', CuttlePlayers.myId);
                                    originStock.addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.renderClientEffectTarget();
                                break;
                            }
                            if (interaction?.type != 'discardPile')
                                break;
                            const card = interaction.card;
                            const cardCommandsDiv = document.getElementById('cardCommands');
                            cardCommandsDiv.replaceChildren();
                            CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                            if (interaction.cardData.effect_instruct) {
                                this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                dojo.addClass('actConfirmEffectInstruct', 'disabled');
                            }
                            const cancelEffect = () => {
                                this.resetCardCommands();
                                CuttleCards.disableAllSelectionModes();
                                CuttleCards.getCardStock('hand', CuttlePlayers.myId).addCard(card);
                                this.hideDiscardPile();
                                this.clientInteraction = null;
                                this.restoreServerGameState();
                            };
                            this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                            this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                            this.renderClientDiscardTarget();
                            break;
                        }
                        case 'client_confirmEffect_playerFromStaging': {
                            const interaction = this.clientInteraction;
                            if (interaction?.type == 'effectTargetPlayer') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    this.clearSelectablePlayerHeaders();
                                    CuttleCards.getCardStock('staging').addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.setupClientTargetPlayers();
                                break;
                            }
                            if (interaction?.type == 'effectTargetCard') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    CuttleCards.disableAllSelectionModes();
                                    CuttleCards.getCardStock('staging').addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.renderClientEffectTarget();
                                break;
                            }
                            if (interaction?.type == 'discardFromHand') {
                                const card = interaction.card;
                                const cardCommandsDiv = document.getElementById('cardCommands');
                                cardCommandsDiv.replaceChildren();
                                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                                if (interaction.cardData.effect_instruct) {
                                    this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                    dojo.addClass('actConfirmEffectInstruct', 'disabled');
                                }
                                const cancelEffect = () => {
                                    this.resetCardCommands();
                                    CuttleCards.disableAllSelectionModes();
                                    CuttleCards.getCardStock('staging').addCard(card);
                                    this.clientInteraction = null;
                                    this.restoreServerGameState();
                                };
                                this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                                this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                                this.renderClientEffectTarget();
                                break;
                            }
                            if (interaction?.type != 'discardPile')
                                break;
                            const card = interaction.card;
                            const cardCommandsDiv = document.getElementById('cardCommands');
                            cardCommandsDiv.replaceChildren();
                            CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                            if (interaction.cardData.effect_instruct) {
                                this.addActionButton('actConfirmEffectInstruct', _(interaction.cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                                dojo.addClass('actConfirmEffectInstruct', 'disabled');
                            }
                            const cancelEffect = () => {
                                this.resetCardCommands();
                                CuttleCards.disableAllSelectionModes();
                                CuttleCards.getCardStock('staging').addCard(card);
                                this.hideDiscardPile();
                                this.clientInteraction = null;
                                this.restoreServerGameState();
                            };
                            this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffect, null, null, 'red');
                            this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffect, 'cardCommands', null, 'red');
                            this.renderClientDiscardTarget();
                            break;
                        }
                        case 'playerForcedDiscard':
                        case 'playersBlockOneOff':
                            break;
                    }
                }
            },
            onSelectionChangeChooseAction: function (selection, lastChange) {
                if (selection?.length != 1) {
                    this.resetCardCommands();
                    if (this.bga?.states?.isOnClientState?.() || this.isOnClientState?.())
                        this.restoreServerGameState();
                    return;
                }
                const card = selection[0];
                this._switchingToCardActionState = true;
                this.clientCardActionCardId = card.id;
                this.clientCardActionOriginState = this.gamedatas.gamestate.name;
                this.setClientState('client_chooseCardAction', {
                    cardId: card.id,
                    descriptionmyturn: _('Choose what to do with this card'),
                });
            },
            renderChooseCardActionButtons: function () {
                const cardId = this.clientCardActionCardId;
                const stock = CuttleCards.manager.getCardStock({ id: cardId });
                const card = stock?.getCards().find(card => card.id == cardId);
                if (!card)
                    return;
                const cardCommandsDiv = document.getElementById('cardCommands');
                cardCommandsDiv.replaceChildren();
                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                if (card.playability.playableForPoints)
                    this.addActionButton('actPointCard', dojo.string.substitute(_('Play for ${points} Point(s)'), { points: CuttleCards.getCardData(card)?.points }), () => this.playCardForPoints(card), 'cardCommands', false, 'blue');
                if (card.points > 0) {
                    this.addActionButton('actScuttleCard', _('Scuttle a Point Card'), () => this.playCardForScuttle(card), 'cardCommands', false, 'blue');
                    if (!card.playability.playableForScuttle) {
                        dojo.addClass('actScuttleCard', 'disabled');
                        if (card.playability.scuttle_reason)
                            this.bga.gameui.addTooltip('actScuttleCard', _(card.playability.scuttle_reason), '');
                    }
                }
                if (card.effect_type) {
                    const cardData = CuttleCards.getCardData(card);
                    this.addActionButton('actEffectCard', dojo.string.substitute(_(cardData?.effect || 'Play for Effect'), { effect_type: cardData?.effect_type }), () => this.playCardForEffect(card), 'cardCommands', false, 'blue');
                    if (!card.playability.playableForEffect) {
                        dojo.addClass('actEffectCard', 'disabled');
                        if (card.playability.effect_reason)
                            this.bga.gameui.addTooltip('actEffectCard', _(card.playability.effect_reason), '');
                    }
                }
                if (card.playability.playableForDiscard)
                    this.addActionButton('actDiscardCard', _('Discard'), () => this.discardCard(card), 'cardCommands', false, 'red');
                const cancelCardAction = () => {
                    this.resetCardCommands();
                    CuttleCards.disableAllSelectionModes();
                    this.restoreServerGameState();
                };
                this.addActionButton('actCancelCardAction', _('Cancel'), cancelCardAction, null, null, 'red');
                this.addActionButton('actCancelCardAction_card', _('Cancel'), cancelCardAction, 'cardCommands', null, 'red');
            },
            renderClientScuttleButtons: function () {
                const card = CuttleCards.getCardStock('pending')?.getCards()[0];
                if (!card)
                    return;
                const cardCommandsDiv = document.getElementById('cardCommands');
                cardCommandsDiv.replaceChildren();
                CuttleCards.manager.getCardElement(card).appendChild(cardCommandsDiv);
                this.addActionButton('actConfirmScuttleInstruct', _('Choose a card to scuttle'), null, 'cardCommands', false, 'gray');
                dojo.addClass('actConfirmScuttleInstruct', 'disabled');
                const cancelScuttleFn = () => {
                    if (this.clientCardActionOriginState == 'playerFromStaging')
                        CuttleCards.getCardStock('staging').addCard(card);
                    else
                        CuttleCards.getCardStock('hand', CuttlePlayers.myId).addCard(card);
                    this.restoreServerGameState();
                };
                this.addActionButton('actCancelScuttleTarget', _('Cancel'), cancelScuttleFn, null, null, 'red');
                this.addActionButton('actCancelScuttleTarget_card', _('Cancel'), cancelScuttleFn, 'cardCommands', null, 'red');
            },
            ///////////////////////////////////////////////////
            //// Utility methods
            isReadOnly() {
                return CuttlePlayers.isSpectator || typeof g_replayFrom != 'undefined' || g_archive_mode;
            },
            resetCardCommands() {
                const tableEl = document.getElementById('table');
                ['cardCommands', 'cardTargetCommands'].forEach(commandId => {
                    const commandEl = document.getElementById(commandId);
                    commandEl.replaceChildren();
                    tableEl.appendChild(commandEl);
                });
            },
            renderClientDiscardTarget() {
                this.renderClientEffectTarget(true);
            },
            renderClientEffectTarget(closeDiscardPile = false) {
                const interaction = this.clientInteraction;
                const targetCommands = document.getElementById('cardTargetCommands');
                targetCommands.replaceChildren();
                this.clearScrapReturnPreview();
                if (!interaction?.targetCard) {
                    document.getElementById('table').appendChild(targetCommands);
                    return;
                }
                const targetCard = interaction.targetCard;
                CuttleCards.manager.getCardElement(targetCard).appendChild(targetCommands);
                this.addActionButton('actConfirmEffectTarget', _(interaction.cardData.effect_target_confirm_text || 'Confirm'), () => {
                    this.bga.actions.performAction('actPlayCardEffect', {
                        cardId: interaction.card.id,
                        targetCardId: targetCard.id
                    })?.then(() => {
                        if (closeDiscardPile)
                            this.hideDiscardPile();
                    });
                }, 'cardTargetCommands', false, 'blue');
                // Card 2 removes the topmost stacked card; show who gets the rest of the stack back.
                if (interaction.card.type == 2 && targetCard.previous_owner_id != null)
                    this.showScrapReturnPreview(targetCard.previous_owner_id);
            },
            clearSelectablePlayerHeaders() {
                document.querySelectorAll('.playertableheader.selectable').forEach(playerHeaderEl => {
                    playerHeaderEl.classList.remove('selectable');
                    playerHeaderEl.onclick = null;
                });
            },
            showScrapReturnPreview(playerId) {
                this.clearScrapReturnPreview();
                const playerHeaderEl = document.querySelector(`#playertable-${playerId} .playertableheader`);
                playerHeaderEl?.classList.add('scrap-return-target');
                playerHeaderEl?.setAttribute('title', _('The rest of this stack will return here'));
            },
            clearScrapReturnPreview() {
                document.querySelectorAll('.playertableheader.scrap-return-target').forEach(el => {
                    el.classList.remove('scrap-return-target');
                    el.removeAttribute('title');
                });
            },
            setupClientTargetPlayers() {
                const interaction = this.clientInteraction;
                this.clearSelectablePlayerHeaders();
                for (const targetPlayerId of interaction.targetPlayerIds) {
                    const playerHeaderEl = document.querySelector(`#playertable-${targetPlayerId} .playertableheader`);
                    if (!playerHeaderEl)
                        continue;
                    playerHeaderEl.classList.add('selectable');
                    playerHeaderEl.onclick = () => this.bga.actions.performAction('actPlayCardEffect', {
                        cardId: interaction.card.id,
                        targetPlayerId
                    });
                }
            },
            async addCardToBlockableActions(card, playerId, targetCard = null, targetPlayerId = null) {
                this.resetCardCommands();
                let stock = CuttleCards.getCardStock('blockableActions');
                let existingCards = stock.getCards();
                await stock.addCard(card);
                let message = "";
                let blockingCardName = null;
                if (existingCards.length > 0) {
                    blockingCardName = existingCards[existingCards.length - 1].name;
                    message = dojo.string.substitute(_('${player_name} is blocking ${card_name}'), { player_name: this.getFormattedPlayerName(playerId), card_name: blockingCardName });
                }
                else if (targetCard != null && targetPlayerId != null) {
                    message = dojo.string.substitute(_('${player_name} is playing against ${target_player_name}\'s ${target_card_name}'), {
                        player_name: this.getFormattedPlayerName(playerId),
                        target_player_name: this.getFormattedPlayerName(targetPlayerId),
                        target_card_name: targetCard.name
                    });
                }
                else if (targetCard != null) {
                    message = dojo.string.substitute(_('${player_name} is playing against ${target_card_name}'), {
                        player_name: this.getFormattedPlayerName(playerId),
                        target_card_name: targetCard.name
                    });
                }
                else if (targetPlayerId != null) {
                    message = dojo.string.substitute(_('${player_name} is playing against ${target_player_name}'), {
                        player_name: this.getFormattedPlayerName(playerId),
                        target_player_name: this.getFormattedPlayerName(targetPlayerId)
                    });
                }
                else {
                    message = dojo.string.substitute(_('${player_name} is playing'), { player_name: this.getFormattedPlayerName(playerId) });
                }
                for (let i = 0; i < existingCards.length; i++) {
                    let cardEl = CuttleCards.manager.getCardElement(existingCards[i]);
                    cardEl.classList.toggle("effect-blocked", (existingCards.length - i) % 2 != 0);
                }
                let cardEl = CuttleCards.manager.getCardElement(card);
                cardEl.classList.toggle("effect-blocked", false);
                cardEl.insertAdjacentHTML('beforeEnd', `<div class="blockable-action-note">${message}</div>`);
            },
            /*
             * Add a timer on an action button :
             * params:
             *  - buttonId : id of the action button
             *  - time : time before auto click
             *  - pref : 0 is disabled (auto-click), 1 if normal timer, 2 if no timer and show normal button
             */
            startActionTimer(buttonId, time, pref, autoclick = false) {
                var button = document.getElementById(buttonId);
                var isReadOnly = this.isReadOnly();
                if (button == null || isReadOnly || pref == 2) {
                    return;
                }
                // If confirm disabled, click on button
                if (pref == 0) {
                    if (autoclick)
                        button.click();
                    return;
                }
                this._actionTimerLabel = button.innerHTML;
                this._actionTimerSeconds = time;
                this._actionTimerFunction = (async (force = false) => {
                    if (!force && this._actionTimerId == null)
                        return;
                    var button = document.getElementById(buttonId);
                    if (button == null) {
                        this.stopActionTimer();
                    }
                    else if (this._actionTimerSeconds-- > 1) {
                        button.innerHTML = this._actionTimerLabel + ' (' + this._actionTimerSeconds + ')';
                        this._actionTimerId = true;
                        await this.bga.gameui.wait(1000);
                        this._actionTimerFunction();
                    }
                    else {
                        button.click();
                    }
                });
                this._actionTimerFunction(true);
            },
            stopActionTimer() {
                delete this._actionTimerId;
            },
            ///////////////////////////////////////////////////
            //// Player's action
            /*
            
                Here, you are defining methods to handle player's action (ex: results of mouse click on
                game objects).
                
                Most of the time, these methods:
                _ check the action is possible at this game state.
                _ make a call to the game server
            
            */
            onDrawPileClick: function () {
                console.log('onDrawPileClick');
                this.bga.actions.performAction("actDrawCard");
            },
            examineDiscardPile: async function () {
                if (document.getElementById('discardViewWrapper').classList.contains('show'))
                    return; // already visible
                let discard = CuttleCards.getCardStock('discard');
                let discardView = CuttleCards.getCardStock('discardView');
                // reveal the discard pile in a user-friendly window
                document.getElementById('discardViewWrapper').classList.add('show');
                await discardView.addCards(discard.getCards());
            },
            hideDiscardPile: async function () {
                if (!document.getElementById('discardViewWrapper').classList.contains('show'))
                    return; // already hidden
                let discard = CuttleCards.getCardStock('discard');
                let discardView = CuttleCards.getCardStock('discardView');
                await discard.addCards(discardView.getCards());
                document.getElementById('discardViewWrapper').classList.remove('show');
            },
            discardCard: function (card) {
                this.bga.actions.performAction("actPlayDiscard", { cardId: card.id });
            },
            playCardForPoints: function (card) {
                this.bga.actions.performAction("actPlayCardPoints", { cardId: card.id });
            },
            playCardForScuttle: function (card) {
                CuttleCards.disableAllSelectionModes();
                CuttleCards.getCardStock('pending').addCard(card);
                this.setClientState(`client_confirmScuttle_${this.clientCardActionOriginState}`, {
                    descriptionmyturn: _('Choose a card to scuttle'),
                });
                this.renderClientScuttleButtons();
                for (var targetPlayerId of CuttlePlayers.getPlayerIds().filter(id => id != CuttlePlayers.myId)) {
                    let allPointCards = CuttleCards.getCardStock('points', targetPlayerId).getCards();
                    let cards = allPointCards.filter(c => c.points > 0 && c.strength < card.strength);
                    if (cards.length > 0) {
                        for (let i = cards.length; i > 0; i--)
                            cards.push(...CuttleCards.getAllDescendants(cards[i - 1], allPointCards));
                        let stock = CuttleCards.getCardStock('points', targetPlayerId);
                        stock.setSelectionMode('multiple', cards);
                        stock.onSelectionChange = (selection, lastchange) => {
                            if (lastchange?.parent_card_id) {
                                stock.unselectCard(lastchange, true);
                                let rootCard = CuttleCards.getRootCard(lastchange, stock.getCards());
                                if (selection.indexOf(rootCard) >= 0)
                                    stock.unselectCard(rootCard);
                                else
                                    stock.selectCard(rootCard);
                                return;
                            }
                            if (selection.length > 1) {
                                selection.filter(c => c != lastchange).forEach(c => stock.unselectCard(c, true));
                                selection = [lastchange];
                            }
                            let cardCommandsDiv = document.getElementById('cardTargetCommands');
                            cardCommandsDiv.replaceChildren();
                            if (selection?.length != 1) {
                                document.getElementById('table').appendChild(cardCommandsDiv);
                                return;
                            }
                            let selectedTargetCard = selection[0];
                            CuttleCards.manager.getCardElement(selectedTargetCard).appendChild(cardCommandsDiv);
                            this.addActionButton('actConfirmScuttleTarget', _('Scuttle this card'), () => this.bga.actions.performAction("actPlayCardScuttle", { cardId: card.id, targetCardId: selectedTargetCard.id }), 'cardTargetCommands', false, 'blue');
                        };
                    }
                }
            },
            playCardForEffect: function (card) {
                if (!card)
                    return;
                if (!card.targets) {
                    this.bga.actions.performAction("actPlayCardEffect", { cardId: card.id });
                    return;
                }
                if (card.targets.discardPile) {
                    CuttleCards.disableAllSelectionModes();
                    CuttleCards.getCardStock('pending').addCard(card);
                    let cardData = CuttleCards.getCardData(card);
                    this.clientInteraction = { type: 'discardPile', card, cardData };
                    this.setClientState(`client_confirmEffect_${this.clientCardActionOriginState}`, {
                        descriptionmyturn: _(cardData.effect_instruct),
                    });
                    this.examineDiscardPile();
                    let stock = CuttleCards.getCardStock('discardView');
                    stock.setSelectionMode('single');
                    stock.onSelectionChange = (selection, lastchange) => {
                        if (selection?.length != 1) {
                            this.clientInteraction.targetCard = null;
                            this.updatePageTitle();
                            this.renderClientEffectButtons(`client_confirmEffect_${this.clientCardActionOriginState}`, {});
                            return;
                        }
                        this.clientInteraction.targetCard = selection[0];
                        this.updatePageTitle();
                        this.renderClientDiscardTarget();
                    };
                }
                else if (Array.isArray(card.targets.players)) {
                    if (card.targets.players.length == 1) {
                        this.bga.actions.performAction("actPlayCardEffect", { cardId: card.id, targetPlayerId: card.targets.players[0] });
                    }
                    else {
                        CuttleCards.disableAllSelectionModes();
                        CuttleCards.getCardStock('pending').addCard(card);
                        let cardData = CuttleCards.getCardData(card);
                        this.clientInteraction = {
                            type: 'effectTargetPlayer',
                            card,
                            cardData,
                            targetPlayerIds: card.targets.players,
                        };
                        this.setClientState(`client_confirmEffect_${this.clientCardActionOriginState}`, {
                            descriptionmyturn: _(cardData.effect_instruct),
                        });
                        return;
                    }
                }
                else if (card.targets.players) {
                    CuttleCards.disableAllSelectionModes();
                    CuttleCards.getCardStock('pending').addCard(card);
                    let cardData = CuttleCards.getCardData(card);
                    const handTargetIds = Object.values(card.targets.players)
                        .flatMap(targetStocks => targetStocks.hand || []);
                    const isDiscardFromHand = card.type == 5 && handTargetIds.length > 0;
                    if (isDiscardFromHand)
                        this.clientInteraction = { type: 'discardFromHand', card, cardData };
                    const targetCardEntries = Object.entries(card.targets.players)
                        .flatMap(([targetPlayerId, targetStocks]) => Object.entries(targetStocks)
                        .map(([stockName, cardIds]) => ({ targetPlayerId, stockName, cardIds })));
                    const isCardTargetInteraction = !isDiscardFromHand && targetCardEntries.length > 0;
                    if (isCardTargetInteraction)
                        this.clientInteraction = { type: 'effectTargetCard', card, cardData };
                    this.setClientState(`client_confirmEffect_${this.clientCardActionOriginState}`, {
                        descriptionmyturn: _(cardData.effect_instruct),
                    });
                    if (isDiscardFromHand) {
                        const stock = CuttleCards.getCardStock('hand', CuttlePlayers.myId);
                        stock.setSelectionMode('single', stock.getCards().filter(handCard => handTargetIds.includes(handCard.id)));
                        stock.onSelectionChange = (selection) => {
                            this.clientInteraction.targetCard = selection?.length == 1 ? selection[0] : null;
                            this.updatePageTitle();
                            this.renderClientEffectTarget();
                        };
                        return;
                    }
                    if (isCardTargetInteraction) {
                        const targetStocks = [];
                        const handlersByStock = new Map();
                        for (const { targetPlayerId, stockName, cardIds } of targetCardEntries) {
                            const stock = CuttleCards.getCardStock(stockName, targetPlayerId);
                            targetStocks.push(stock);
                            const allStockCards = stock.getCards();
                            let selectableCards = allStockCards.filter(targetCard => cardIds.includes(targetCard.id));
                            if (card.blockable_by_shield && CuttlePlayers.getPlayerShield(targetPlayerId)) {
                                selectableCards = selectableCards.filter(targetCard => !CuttleCards.isCardShielded(targetCard, allStockCards));
                                for (let i = selectableCards.length - 1; i >= 0; i--)
                                    selectableCards.push(...CuttleCards.getAllDescendants(selectableCards[i], allStockCards));
                            }
                            stock.setSelectionMode('multiple', selectableCards);
                            stock.getElement()?.classList.add('playing-blockable-card');
                            const handleSelectionChange = (selection, lastchange) => {
                                // card 2 only offers the topmost Jack, so the click itself is the target
                                if (card.type != 2 && lastchange?.parent_card_id) {
                                    stock.unselectCard(lastchange, true);
                                    const rootCard = CuttleCards.getRootCard(lastchange, stock.getCards());
                                    if (selection.indexOf(rootCard) >= 0)
                                        stock.unselectCard(rootCard);
                                    else
                                        stock.selectCard(rootCard);
                                    return;
                                }
                                if (selection.length > 1) {
                                    selection.filter(targetCard => targetCard != lastchange).forEach(targetCard => stock.unselectCard(targetCard, true));
                                    selection = [lastchange];
                                }
                                if (selection.length == 1) {
                                    // only one target card is allowed across all opponents' stocks at a time
                                    targetStocks.filter(otherStock => otherStock != stock).forEach(otherStock => {
                                        otherStock.onSelectionChange = null;
                                        otherStock.unselectAll();
                                        otherStock.onSelectionChange = handlersByStock.get(otherStock);
                                    });
                                }
                                this.clientInteraction.targetCard = selection?.length == 1 ? selection[0] : null;
                                this.updatePageTitle();
                                this.renderClientEffectTarget();
                            };
                            stock.onSelectionChange = handleSelectionChange;
                            handlersByStock.set(stock, handleSelectionChange);
                        }
                        return;
                    }
                    let cardCommandsDiv = document.getElementById('cardCommands');
                    cardCommandsDiv.replaceChildren();
                    let cardDiv = CuttleCards.manager.getCardElement(card);
                    cardDiv.appendChild(cardCommandsDiv);
                    if (cardData.effect_instruct) {
                        this.addActionButton('actConfirmEffectInstruct', _(cardData.effect_instruct), null, 'cardCommands', false, 'gray');
                        dojo.addClass('actConfirmEffectInstruct', 'disabled');
                    }
                    const cancelEffectFn = () => {
                        if (this.clientCardActionOriginState == 'playerFromStaging')
                            CuttleCards.getCardStock('staging').addCard(card);
                        else
                            CuttleCards.getCardStock('hand', CuttlePlayers.myId).addCard(card);
                        CuttleCards.disableAllSelectionModes();
                        this.restoreServerGameState();
                    };
                    this.addActionButton('actCancelEffectTarget', _('Cancel'), cancelEffectFn, null, null, 'red');
                    this.addActionButton('actCancelEffectTarget_card', _('Cancel'), cancelEffectFn, 'cardCommands', null, 'red');
                    for (const [targetPlayerId, targetStocks] of Object.entries(card.targets.players)) {
                        for (const [stockName, cardIds] of Object.entries(targetStocks)) {
                            let stock = CuttleCards.getCardStock(stockName, targetPlayerId);
                            let allStockCards = stock.getCards();
                            let selectableCards = allStockCards.filter(c => cardIds.includes(c.id));
                            if (card.blockable_by_shield && CuttlePlayers.getPlayerShield(targetPlayerId)) {
                                selectableCards = selectableCards.filter(c => !CuttleCards.isCardShielded(c, allStockCards));
                                for (let i = selectableCards.length - 1; i >= 0; i--) {
                                    selectableCards.push(...CuttleCards.getAllDescendants(selectableCards[i], allStockCards));
                                }
                            }
                            stock.setSelectionMode('multiple', selectableCards);
                            stock.getElement()?.classList.add('playing-blockable-card');
                            stock.onSelectionChange = (selection, lastchange) => {
                                if (lastchange?.parent_card_id) {
                                    stock.unselectCard(lastchange, true);
                                    let rootCard = CuttleCards.getRootCard(lastchange, stock.getCards());
                                    if (selection.indexOf(rootCard) >= 0)
                                        stock.unselectCard(rootCard);
                                    else
                                        stock.selectCard(rootCard);
                                    return;
                                }
                                if (selection.length > 1) {
                                    selection.filter(c => c != lastchange).forEach(c => stock.unselectCard(c, true));
                                    selection = [lastchange];
                                }
                                let cardCommandsDiv = document.getElementById('cardTargetCommands');
                                cardCommandsDiv.replaceChildren();
                                if (selection?.length != 1) {
                                    document.getElementById('table').appendChild(cardCommandsDiv);
                                    return;
                                }
                                let selectedTargetCard = selection[0];
                                CuttleCards.manager.getCardElement(selectedTargetCard).appendChild(cardCommandsDiv);
                                this.addActionButton('actConfirmEffectTarget', _(cardData?.effect_target_confirm_text || 'Confirm'), () => this.bga.actions.performAction("actPlayCardEffect", { cardId: card.id, targetCardId: selectedTargetCard.id }), 'cardTargetCommands', false, 'blue');
                            };
                        }
                    }
                }
            },
            ///////////////////////////////////////////////////
            //// Reaction to cometD notifications
            onGameUserPreferenceChanged: function (pref_id, pref_value) {
                switch (pref_id) {
                    case 100: // theme change
                        document.documentElement.classList.toggle('theme_cuttlefish', pref_value == 1);
                        document.documentElement.classList.toggle('theme_bga', pref_value == 2);
                        break;
                }
            },
            onDealerChanged: function (dealerId) {
                document.querySelectorAll('.playerstatus-container')
                    .forEach(el => {
                    el.classList.toggle('is-dealer', el.classList.contains(`playerstatus-container-${dealerId}`));
                });
                CuttlePlayers.dealerId = dealerId;
            },
            onPlayerCardCountChanged: function (playerId, cardCount) {
                document.querySelectorAll(`.playerstatus-cardcount-${playerId}`)
                    .forEach(el => {
                    el.innerText = cardCount;
                });
            },
            onPlayerPointsChanged: function (playerId, points) {
                document.querySelectorAll(`.playerstatus-points-${playerId}`)
                    .forEach(el => {
                    el.innerText = points;
                });
            },
            onPlayerTargetPointsChanged: function (playerId, targetPoints) {
                document.querySelectorAll(`.playerstatus-targetpoints-${playerId}`)
                    .forEach(el => {
                    el.innerText = targetPoints;
                });
            },
            onPlayerShieldChanged: function (playerId, shielded) {
                document.querySelectorAll(`.playerstatus-container-${playerId}`)
                    .forEach(el => {
                    el.classList.toggle('player-shielded', !!shielded);
                });
                CuttlePlayers.setPlayerShield(playerId, !!shielded);
            },
            onPlayerSpyglassChanged: function (playerId, hasSpyglass) {
                let playerTableEl = document.getElementById(`playertable-${playerId}`);
                if (playerId == CuttlePlayers.myId || CuttlePlayers.isSpectator) {
                    let hadSpyglass = playerTableEl.classList.contains('has-spyglass');
                    if (hadSpyglass && !hasSpyglass) {
                        // hide player hands
                        for (let handPlayerId of CuttlePlayers.getPlayerIds()) {
                            if (handPlayerId == CuttlePlayers.myId)
                                continue;
                            let stock = CuttleCards.getCardStock('hand', handPlayerId);
                            for (let card of stock.getCards()) {
                                stock.setCardVisible({ id: card.id }, false, { updateMain: true });
                            }
                        }
                    }
                }
                document.querySelectorAll(`.playerstatus-container-${playerId}`)
                    .forEach(el => {
                    el.classList.toggle('has-spyglass', !!hasSpyglass);
                });
            },
            setupNotifications: function () {
                console.log('notifications subscriptions setup');
                this.bga.gameui.notifqueue.setSynchronous('endRound', 3000);
                this.bga.notifications.setupPromiseNotifications();
                this.bga.gameui.notifqueue.setIgnoreNotificationCheck('cardDrawn', (notif) => (notif.args.playerId == CuttlePlayers.myId));
                this.bga.gameui.notifqueue.setIgnoreNotificationCheck('revealHand', (notif) => (notif.args.playerId == CuttlePlayers.myId));
            },
            handleCommonNotifArgs: async function (args) {
                if (!args)
                    return;
                let recalcPlayerCardCounts = false;
                if (args.playerReturnedCardIds)
                    for (let $playerId in args.playerReturnedCardIds)
                        CuttlePlayers.setReturnedCardId($playerId, args.playerReturnedCardIds[$playerId]);
                if (args.playerScores)
                    for (let $playerId in args.playerScores)
                        this.bga.playerPanels.getScoreCounter($playerId).setValue(parseInt(args.playerScores[$playerId]));
                if (args.playerPoints)
                    for (let $playerId in args.playerPoints)
                        this.onPlayerPointsChanged($playerId, args.playerPoints[$playerId]);
                if (args.targetPoints)
                    for (let $playerId in args.targetPoints)
                        this.onPlayerTargetPointsChanged($playerId, args.targetPoints[$playerId]);
                if (args.playerSpyglasses)
                    for (let $playerId in args.playerSpyglasses)
                        this.onPlayerSpyglassChanged($playerId, args.playerSpyglasses[$playerId]);
                if (args.playerShields)
                    for (let $playerId in args.playerShields)
                        this.onPlayerShieldChanged($playerId, args.playerShields[$playerId]);
                if (args.unstageCards)
                    await CuttleCards.getCardStock('deck').addCards(args.unstageCards, { finalSide: 'back' });
                if (args.moveToPoints && args.playerId) {
                    this.resetCardCommands();
                    await CuttleCards.getCardStock('points', args.playerId).addCards(args.moveToPoints);
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToEffects && args.playerId) {
                    this.resetCardCommands();
                    await CuttleCards.getCardStock('effects', args.playerId).addCards(args.moveToEffects);
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToHand && args.playerId) {
                    this.resetCardCommands();
                    await CuttleCards.getCardStock('hand', args.playerId).addCards(args.playerId == CuttlePlayers.myId || CuttlePlayers.getPlayerHasSpyglass(CuttlePlayers.myId)
                        ? args.moveToHand
                        : args.moveToHand.map(c => ({ id: c.id })));
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToOtherHand) {
                    for (let $playerId in args.moveToOtherHand)
                        await CuttleCards
                            .getCardStock('hand', $playerId)
                            .addCards($playerId == CuttlePlayers.myId || CuttlePlayers.getPlayerHasSpyglass(CuttlePlayers.myId)
                            ? args.moveToOtherHand[$playerId]
                            : args.moveToOtherHand[$playerId].map(c => ({ id: c.id })));
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToOtherPoints) {
                    for (let $playerId in args.moveToOtherPoints)
                        await CuttleCards.getCardStock('points', $playerId).addCards(args.moveToOtherPoints[$playerId]);
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToOtherEffects) {
                    for (let $playerId in args.moveToOtherEffects)
                        await CuttleCards.getCardStock('effects', $playerId).addCards(args.moveToOtherEffects[$playerId]);
                    recalcPlayerCardCounts = true;
                }
                if (args.drawToHand && args.playerId) {
                    await CuttleCards.getCardStock('hand', args.playerId).addCards(args.drawToHand, { fromElement: document.getElementById('drawpile'), initialSide: 'back', finalSide: 'front' });
                    await CuttleCards.getCardStock('deck').setCardNumber(CuttleCards.getCardStock('deck').getCardNumber() - (args.drawToHand.length || 1) || 0);
                    recalcPlayerCardCounts = true;
                }
                if (args.drawToStaging) {
                    await CuttleCards.getCardStock('staging').addCards(args.drawToStaging, { fromElement: document.getElementById('drawpile'), initialSide: 'back', finalSide: 'front' });
                    await CuttleCards.getCardStock('deck').setCardNumber(CuttleCards.getCardStock('deck').getCardNumber() - (args.drawToStaging.length || 1) || 0);
                }
                if (args.moveToDiscard) {
                    this.resetCardCommands();
                    const discardStock = CuttleCards.getCardStock('discard');
                    const sourceHand = args.playerId ? CuttleCards.getCardStock('hand', args.playerId) : null;
                    for (const card of args.moveToDiscard) {
                        if (!discardStock.contains(card))
                            await discardStock.addCard(card, {
                                fromStock: sourceHand,
                                finalSide: 'front'
                            });
                    }
                    recalcPlayerCardCounts = true;
                }
                if (args.moveToDrawPile) {
                    await CuttleCards.getCardStock('deck').addCards(args.moveToDrawPile.map(c => ({ id: c.id })), { finalSide: 'back' });
                    await CuttleCards.getCardStock('deck').setCardNumber(CuttleCards.getCardStock('deck').getCardNumber() + (args.moveToDrawPile.length || 1) || 0);
                }
                CuttleCards.refreshAllQueenShields();
                if (args.playerHands) {
                    //let haveSpyglass = CuttlePlayers.getPlayerHasSpyglass(CuttlePlayers.myId);
                    for (let playerId in args.playerHands) {
                        if (playerId == CuttlePlayers.myId)
                            continue;
                        let stock = CuttleCards.getCardStock('hand', playerId);
                        for (let card of args.playerHands[playerId]) {
                            stock.setCardVisible(card, !!card.type, { updateMain: true });
                        }
                    }
                    recalcPlayerCardCounts = true;
                }
                if (args.deckCount != null)
                    await CuttleCards.getCardStock('deck').setCardNumber(args.deckCount);
                if (recalcPlayerCardCounts) {
                    CuttlePlayers.getPlayerIds().forEach((playerId) => {
                        this.onPlayerCardCountChanged(playerId, CuttleCards.getCardStock('hand', playerId)?.getCards().length || 0);
                    });
                }
            },
            notif_newRound: async function (args) {
                console.log('notif_newRound', args);
                await this.handleCommonNotifArgs(args);
                let roundMarkerEl = document.getElementById('roundMarker');
                if (roundMarkerEl)
                    roundMarkerEl.innerText = dojo.string.substitute(_('Round ${current_round} (First to ${winning_score})'), {
                        current_round: args.current_round,
                        winning_score: CuttleRules.winningScore
                    });
                this.onDealerChanged(args.dealerId);
                let deck = await CuttleCards.resetDeck();
                await deck.shuffle();
            },
            notif_endRound: async function (args) {
                console.log('notif_endRound', args.args, this.bga.gameui.notifqueue);
                await this.handleCommonNotifArgs(args.args);
            },
            notif_passed: async function (args) { console.log('notif_passed', args); await this.handleCommonNotifArgs(args); },
            notif_cardPlayed: async function (args) { console.log('notif_cardPlayed', args); await this.handleCommonNotifArgs(args); },
            notif_cardPlayed_3: async function (args) {
                console.log('notif_cardPlayed_3', args);
                if (args.moveToHand) {
                    await CuttleCards.getCardStock('staging').addCards(args.moveToHand);
                }
                await this.bga.gameui.wait(1500);
                await this.handleCommonNotifArgs(args);
            },
            notif_cardDrawnSelf: async function (args) { console.log('notif_cardDrawnSelf', args); await this.handleCommonNotifArgs(args); },
            notif_cardDrawn: async function (args) { console.log('notif_cardDrawn', args); await this.handleCommonNotifArgs(args); },
            notif_cardPlaying: async function (args) {
                console.log('notif_cardPlaying', args);
                await this.handleCommonNotifArgs(args);
                if (args.blockableAction?.card) {
                    await this.addCardToBlockableActions(args.blockableAction.card, args.blockableAction.activePlayerId, args.blockableAction.targetCard, args.blockableAction.targetPlayerId);
                }
            },
            notif_revealHand: async function (args) { console.log('notif_revealHand', args); await this.handleCommonNotifArgs(args); },
            notif_effectBlocked: async function (args) { console.log('notif_effectBlocked', args); await this.handleCommonNotifArgs(args); },
            notif_effectAllowed: async function (args) { console.log('notif_effectAllowed', args); await this.handleCommonNotifArgs(args); },
        };
        this.bga = bga;
        Object.assign(this, this.implementation);
        this.initialize();
    }
}

export { Game };
