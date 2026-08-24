<?php

declare(strict_types=1);

namespace Bga\Games\cuttle\States;

use Bga\GameFramework\StateType;
use Bga\GameFramework\States\GameState;
use Bga\GameFramework\States\PossibleAction;
use Bga\Games\cuttle\Game;

class PlayersBlockOneOff extends GameState
{
    function __construct(
        protected Game $game,
    ) {
        parent::__construct($game,
            id: 11,
            type: StateType::MULTIPLE_ACTIVE_PLAYER,
            name: 'playersBlockOneOff',
            description: clienttranslate('Players may block one-off effect'),
            descriptionMyTurn: clienttranslate('${actingPlayerName} is playing a one-off effect, ${you} may block or allow it'),
            transitions: [
                'complete' => 12,
            ]
        );
    }

    public function getArgs(): array
    {
        return $this->game->argPlayersBlockOneOff();
    }

    public function onEnteringState(): void
    {
        $this->game->stPlayersBlockOneOff();
    }

    #[PossibleAction]
    public function actBlockOneOff(int $cardId, int $currentPlayerId): void
    {
        $this->game->actBlockOneOff($cardId);
    }

    #[PossibleAction]
    public function actAllowOneOff(int $currentPlayerId): void
    {
        $this->game->actAllowOneOff();
    }

    public function zombie(int $playerId): void
    {
        // Default zombie action: allow the effect
        $this->actAllowOneOff($playerId);
    }
}
