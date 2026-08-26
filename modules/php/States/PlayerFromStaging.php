<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\Games\cuttle\Game;

class PlayerFromStaging extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 20,
            type: StateType::ACTIVE_PLAYER,
            name: 'playerFromStaging',
            description: clienttranslate('${actplayer} must play one of the revealed cards'),
            descriptionMyTurn: clienttranslate('${you} must play one of the revealed cards'),
            transitions: [
                'endTurn' => 95,
                'playFromStaging' => 20,
                'blockableEffect' => 11,
                'forceDiscard' => 91,
                'zombiePass' => 95,
            ]
        );
    }

    public function getArgs(): array
    {
        return $this->game->argPlayerChooseAction();
    }

    #[PossibleAction]
    public function actPlayCardPoints(int $cardId, int $activePlayerId): string
    {
        return $this->game->actPlayCardPoints($cardId);
    }

    #[PossibleAction]
    public function actPlayCardEffect(int $cardId, ?int $targetCardId, ?int $targetPlayerId, int $activePlayerId): void
    {
        $this->game->actPlayCardEffect($cardId, $targetCardId, $targetPlayerId);
    }

    #[PossibleAction]
    public function actPlayCardScuttle(int $cardId, int $targetCardId, int $activePlayerId): string
    {
        return $this->game->actPlayCardScuttle($cardId, $targetCardId);
    }

    #[PossibleAction]
    public function actPlayDiscard(int $cardId, ?int $cardId2, int $activePlayerId): string
    {
        return $this->game->actPlayDiscard($cardId, $cardId2, false);
    }

    public function zombie(int $playerId): string
    {
        // Default to first possible play action or pass
        $cards = $this->game->stateGetStagingCards();
        if (count($cards) > 0)
            return $this->game->actPlayDiscard($cards[0]['id'], null, false);
        else
            $this->game->stateNextState('endTurn');

        return 'endTurn';
    }
}
