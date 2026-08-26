import { CuttleCards } from './cuttle-cards';
import { CuttlePlayers } from './cuttle-players';

export let CuttleStates: any = {};

{
    class PlayerChooseAction {
        constructor(private game: any, private bga: any) {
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
            playerHand.setSelectionMode('single', handCards.filter(c =>
                c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect
            ));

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
            playerHand.setSelectionMode('single', handCards.filter(c =>
                c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect
            ));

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
            this.game.addActionButton('actPass-btn',
                passCount >= 2
                    ? _('Pass (3/3 - Round will end in a tie)')
                    : _('Pass (${count}/3)').replace('${count}', passCount + 1),
                () => this.game.bga.actions.performAction('actPass'), null, null, 'gray');
        }
    }

    class PlayerFromStaging {
        constructor(private game: any, private bga: any) {
            this.game = game;
            this.bga = bga;
        }

        onEnteringState(args, isCurrentPlayerActive) {
            if (!this.game.cardStocksReady || !isCurrentPlayerActive || this.game.isReadOnly())
                return;

            const lineCards = CuttleCards.getCardStock('staging').getCards().map(c => CuttleCards.updateCardPlayability(c));
            let playableCards = lineCards.filter(c =>
                c.playability.playableForPoints ||
                c.playability.playableForScuttle ||
                c.playability.playableForEffect
            );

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
        constructor(private game: any, private bga: any) {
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
                } else {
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
        constructor(private game: any, private bga: any) {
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
                this.game.addActionButton(`actBlockOneOff${card.id}-btn`,
                    dojo.string.substitute(_('Block with ${card_name}'), { card_name: card.name }),
                    () => this.game.bga.actions.performAction('actBlockOneOff', { cardId: card.id }));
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
        constructor(private game: any, private bga: any) {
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
        constructor(private game: any, private bga: any) {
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
        constructor(private game: any, private bga: any, private stateName: any) {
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
