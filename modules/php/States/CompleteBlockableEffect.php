<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\Games\cuttle\Game;

class CompleteBlockableEffect extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 12,
            type: StateType::GAME,
            name: 'completeBlockableEffect',
            transitions: [
                'playFromStaging' => 20,
                'forceDiscard' => 91,
                'endTurn' => 95
            ]
        );
    }

    public function getArgs(): array
    {
        return [];
    }

    public function onEnteringState(): void
    {
        $blockableActionQueue = $this->game->stateGlobalsGet('blockable_action_queue');
        [
            'activePlayerId' => $originalActionPlayerId,
            'cardId' => $cardId,
            'targetCardId' => $targetCardId,
            'targetPlayerId' => $targetPlayerId,
        ] = $blockableActionQueue[0];

        $card = $this->game->stateGetCardById($cardId);

        $moveToDiscard = [];
        for ($i = 1; $i < count($blockableActionQueue); $i++) {
            $moveToDiscard[] = $this->game->stateGetCardById($blockableActionQueue[$i]['cardId']);
        }

        if (count($blockableActionQueue) % 2 == 0) {
            // block original effect
            array_unshift($moveToDiscard, $card);

            $this->game->stateMoveCardsToDiscard($moveToDiscard);

            $this->game->notifyAllPlayers("effectBlocked", clienttranslate('Card ${card_name} effect is blocked'), [
                "card_name" => $card['name'],
                "moveToDiscard" => $moveToDiscard,
            ]);

            $this->game->stateChangeActivePlayer($originalActionPlayerId);
            $this->game->stateNextState("endTurn");
        } else {
            // allow original effect
            $targetCard = null;
            if ($targetCardId != null) {
                $targetCard = $this->game->stateGetCardById($targetCardId);
            }

            $this->game->stateMoveCardsToDiscard($moveToDiscard);

            $this->game->stateChangeActivePlayer($originalActionPlayerId);
            $this->game->stateExecutePlayCardEffect($originalActionPlayerId, ['moveToDiscard' => $moveToDiscard], $card, $targetCard, $targetPlayerId);
        }

        $this->game->stateGlobalsDelete('blockable_action_queue');
    }
}
