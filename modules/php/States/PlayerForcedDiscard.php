<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\Games\cuttle\Game;

class PlayerForcedDiscard extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 30,
            type: StateType::ACTIVE_PLAYER,
            name: 'playerForcedDiscard',
            description: clienttranslate('${actplayer} must choose 2 cards to discard'),
            descriptionMyTurn: clienttranslate('${you} must choose 2 cards to discard'),
            transitions: [
                'endTurn' => 92,
            ]
        );
    }

    public function getArgs(): array
    {
        return $this->game->argPlayerChooseAction();
    }

    #[PossibleAction]
    public function actPlayDiscard(int $cardId, ?int $cardId2, int $activePlayerId): string
    {
        return $this->game->actPlayDiscard($cardId, $cardId2, true);
    }

    public function zombie(int $playerId): string
    {
        // Auto-select first two cards to discard
        $cards = $this->game->stateGetHandCards($playerId);
        if (count($cards) >= 2)
            return $this->game->actPlayDiscard($cards[0]['id'], $cards[1]['id'], true);
        else if (count($cards) === 1)
            return $this->game->actPlayDiscard($cards[0]['id'], null, true);
        else
            $this->game->stateNextState('endTurn');

        return 'endTurn';
    }
}
