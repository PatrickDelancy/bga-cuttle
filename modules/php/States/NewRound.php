<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class NewRound extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 94,
            type: StateType::GAME,
            name: 'newRound',
            updateGameProgression: true,
            transitions: ['' => 10]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $this->game->stateGlobalsInc(\K_ROUND_NUMBER, 1);
        $this->game->stateGlobalsSet(\K_PASS_COUNT, 0);

        $this->game->dbClearCardParentIds();
        $this->game->dbClearCardPlayMeta();
        $this->game->dbClearPlayerReturnedCardIds();
        $this->game->stateMoveAllCardsToDeck();
        $this->game->stateShuffleDeck();

        $this->game->dbResetPlayerPoints();

        // Deal cards to each players
        $playerIds = $this->game->stateGetPlayerIds();
        $dealerId = $this->game->stateGlobalsGet(\K_DEALER_ID);

        $this->game->bga->notify->all(
            "newRound",
            clienttranslate('Round ${current_round} begins'),
            array_merge_recursive($this->game->dbRecalculatePlayerStatuses(), [
                "current_round" => $this->game->stateGlobalsGet(\K_ROUND_NUMBER),
                "dealerId" => $dealerId,
            ])
        );

        foreach ($playerIds as $playerId) {
            $initialHandCards = $playerId == $dealerId
                ? $this->game->stateGlobalsGet(\RULE_STARTING_HAND_SIZE_DEALER)
                : $this->game->stateGlobalsGet(\RULE_STARTING_HAND_SIZE_PLAYER);

            $cards = $this->game->statePickDeckCardsToHand($initialHandCards, $playerId);

            $this->game->bga->notify->player($playerId, "cardDrawnSelf", clienttranslate('You start the round with ${card_names} in your hand'), [
                "playerId" => $playerId,
                "drawToHand" => $cards,
                "card_names" => implode(', ', array_map(fn($c) => clienttranslate($c['name']), $cards)),
                "i18n" => ['card_name'],
            ]);

            $this->game->bga->notify->all("cardDrawn", clienttranslate('${player_name} starts the round with ${card_count} cards in their hand'), [
                "playerId" => $playerId,
                "player_name" => $this->game->getPlayerNameById($playerId),
                "card_count" => count($cards),
                "drawToHand" => \Bga\Games\cuttle\Card::onlyIds($cards),
            ]);
        }

        $this->game->stateChangeActivePlayer($this->game->getPlayerAfter($dealerId));
        $this->game->stateNextState("");
    }
}
